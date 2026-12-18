import { PlanLimitsService } from '../plans/plan-limits.service';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { hashPassword } from '@educore/database';
import type { AcceptInvitationInput, CreateInvitationInput } from '@educore/validation';
import { AuditService } from '../audit/audit.service';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { currentContext, withTenant } from '../context/request-context';
import { PrismaService } from '../database/prisma.service';
import { ApiException } from '../errors/api-exception';
import { MailService } from '../mail/mail.service';
import {
  invitationMail,
  studentSpaceInvitationMail,
  studentSpaceOpenedMail,
} from '../mail/templates';
import { randomToken, sha256 } from './crypto';
import { InvitationRepository } from './invitation.repository';

const INVITATION_TTL_MS = 7 * 86_400_000;

const INVALID = new ApiException(
  HttpStatus.NOT_FOUND,
  'INVITATION_INVALID',
  'Cette invitation est invalide ou a expiré.',
);

export interface InvitationPreview {
  institutionName: string;
  email: string;
  roleName: string;
  accountExists: boolean;
  /**
   * Nom et prénom déjà connus de l'établissement (dossier étudiant, fiche enseignant ou fiche du personnel) :
   * la personne ne les ressaisit pas.
   */
  holder: { firstName: string; lastName: string } | null;
  /** `student` : invitation à l'espace étudiant. */
  holderKind: 'student' | 'staff' | null;
}

/**
 * Invitations : seule porte d'entrée des comptes du back-office (pas d'inscription publique).
 * L'interface d'administration des utilisateurs arrive au module 03 ; ce service en fournit la base.
 */
@Injectable()
export class InvitationService {
  private readonly logger = new Logger(InvitationService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly repository: InvitationRepository,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly limits: PlanLimitsService,
  ) {}

  /**
   * `trusted` : invitation du premier Directeur général par le Super Admin (module 19), qui a vérifié
   * platform.institution.create ; le contrôle anti-escalade, fait sur les droits dans l'établissement, ne s'applique pas.
   * Il ne s'applique pas non plus au rôle Étudiant attribué depuis la fiche d'un étudiant (`studentId`, module 17) :
   * la route a vérifié students.student.update et le rôle ne donne accès qu'aux données de l'étudiant lui-même.
   * `studentId` : dossier relié au compte à l'acceptation.
   */
  async create(
    input: CreateInvitationInput,
    options: { trusted?: boolean; studentId?: string } = {},
  ): Promise<{ id: string; email: string; expiresAt: Date }> {
    const ctx = currentContext();
    const institutionId = ctx.institutionId;
    if (!institutionId) throw new Error('Établissement courant requis.');

    const role = await this.repository.findRole(input.roleId);
    if (!role) throw new ApiException(HttpStatus.NOT_FOUND, 'ROLE_NOT_FOUND', 'Rôle introuvable.');

    // Pas d'escalade (PERMISSIONS.md §1) : sans roles.assignment.manage, on n'attribue pas un rôle qui donne
    // plus que ses propres droits. Le titulaire de roles.assignment.manage (Directeur général) attribue tous les
    // rôles de son établissement, y compris ceux dont il n'exerce pas les actions (saisie des notes, caisse…).
    if (!options.trusted && !ctx.permissions?.has('roles.assignment.manage')) {
      const granted = await this.repository.rolePermissionCodes(role.id);
      const missing = granted.filter((code) => !ctx.permissions?.has(code));
      if (missing.length > 0) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'ROLE_ESCALATION',
          "Vous ne pouvez pas attribuer un rôle qui donne des droits que vous n'avez pas.",
          { permissions: missing },
        );
      }
    }

    const existingUser = await this.repository.findUserIdByEmail(input.email);
    if (existingUser) {
      const membership = await this.repository.findMembership(existingUser.id);
      if (membership?.status === 'active') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'ALREADY_MEMBER',
          'Cette personne fait déjà partie de l’établissement.',
        );
      }
    }

    // Module 19 : limite d'utilisateurs de l'offre souscrite.
    await this.limits.assertCanAdd('users');
    await this.repository.revokePending(input.email);
    const token = randomToken();
    const invitation = await this.repository.create({
      institutionId,
      email: input.email,
      tokenHash: sha256(token),
      roleId: role.id,
      scopeType: input.scopeType,
      scopeId: input.scopeId ?? null,
      studentId: options.studentId ?? null,
      expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      createdById: ctx.userId ?? null,
    });

    const institution = await this.repository.findInstitution(institutionId);
    try {
      await this.mail.send(
        this.invitationMessage(
          input.email,
          institution?.name ?? 'EDUCORE',
          role.name,
          token,
          Boolean(options.studentId),
        ),
      );
    } catch (error) {
      this.logger.error(`Envoi de l'invitation impossible : ${(error as Error).message}`);
      await this.repository.revoke(invitation.id);
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'MAIL_UNAVAILABLE',
        "L'invitation n'a pas pu être envoyée par e-mail. Réessayez dans quelques instants.",
      );
    }

    await this.audit.log({
      action: 'users.invitation.created',
      entity: 'invitation',
      entityId: invitation.id,
      after: {
        email: input.email,
        roleId: role.id,
        scopeType: input.scopeType,
        scopeId: input.scopeId ?? null,
      },
    });
    return { id: invitation.id, email: invitation.email, expiresAt: invitation.expiresAt };
  }

  /**
   * Renvoi d'une invitation ouverte : nouveau lien (l'ancien ne fonctionne plus), nouvelle échéance de 7 jours.
   */
  async resend(id: string): Promise<{ id: string; email: string; expiresAt: Date }> {
    const invitation = await this.repository.findOpen(id);
    if (!invitation || invitation.role.deletedAt) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Invitation introuvable.');
    }
    const token = randomToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const previous = { tokenHash: invitation.tokenHash, expiresAt: invitation.expiresAt };
    await this.repository.renew(invitation.id, sha256(token), expiresAt);
    const institution = await this.repository.findInstitution(invitation.institutionId);
    try {
      await this.mail.send(
        this.invitationMessage(
          invitation.email,
          institution?.name ?? 'EDUCORE',
          invitation.role.name,
          token,
          Boolean(invitation.studentId),
        ),
      );
    } catch (error) {
      this.logger.error(`Renvoi de l'invitation impossible : ${(error as Error).message}`);
      await this.repository.renew(invitation.id, previous.tokenHash, previous.expiresAt);
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'MAIL_UNAVAILABLE',
        "L'invitation n'a pas pu être envoyée par e-mail. Réessayez dans quelques instants.",
      );
    }
    await this.audit.log({
      action: 'users.invitation.resent',
      entity: 'invitation',
      entityId: invitation.id,
      after: { email: invitation.email, expiresAt: expiresAt.toISOString() },
    });
    return { id: invitation.id, email: invitation.email, expiresAt };
  }

  /**
   * Espace étudiant (module 17) : ouvre le compte en ligne d'un dossier étudiant.
   * - adresse d'un membre actif de l'établissement : le compte est relié tout de suite et reçoit le rôle Étudiant ;
   * - sinon : invitation par e-mail (rôle Étudiant), le compte est relié au dossier quand elle est acceptée.
   * Les invitations encore ouvertes du dossier sont révoquées (une seule à la fois). La route appelante a vérifié
   * students.student.update et la visibilité du dossier.
   */
  async openStudentSpace(
    studentId: string,
    email: string,
  ): Promise<{ status: 'linked' | 'invited'; email: string; expiresAt: Date | null }> {
    const ctx = currentContext();
    const institutionId = ctx.institutionId;
    if (!institutionId) throw new Error('Établissement courant requis.');
    const role = await this.repository.findRoleByCode('student');
    if (!role) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'STUDENT_ROLE_MISSING',
        'Le rôle « Étudiant » n’existe plus dans l’établissement : recréez-le dans Rôles et permissions.',
      );
    }
    await this.repository.revokeStudentPending(studentId);

    const existing = await this.repository.findUserIdByEmail(email);
    const membership = existing ? await this.repository.findMembership(existing.id) : null;
    if (!existing || membership?.status !== 'active') {
      const invitation = await this.create(
        { email, roleId: role.id, scopeType: 'institution' },
        { trusted: true, studentId },
      );
      return { status: 'invited', email, expiresAt: invitation.expiresAt };
    }

    await this.prisma.tx(async (tx) => {
      await this.linkStudent(tx, studentId, existing.id);
      await this.repository.ensureRole(tx, {
        institutionId,
        userId: existing.id,
        roleId: role.id,
        scopeType: 'institution',
        scopeId: null,
        createdById: ctx.userId ?? null,
      });
      await this.audit.log(
        {
          action: 'users.student_space.linked',
          entity: 'student',
          entityId: studentId,
          after: { userId: existing.id, email, roleId: role.id },
        },
        tx,
      );
    });
    const institution = await this.repository.findInstitution(institutionId);
    try {
      await this.mail.send(
        studentSpaceOpenedMail(
          email,
          institution?.name ?? 'EDUCORE',
          `${this.env.APP_URL}/connexion`,
        ),
      );
    } catch (error) {
      // Le compte est relié : l'e-mail n'est qu'une information, son échec ne défait rien.
      this.logger.warn(
        `Avis d'ouverture de l'espace étudiant non envoyé : ${(error as Error).message}`,
      );
    }
    return { status: 'linked', email, expiresAt: null };
  }

  /** Invitation ouverte et valable de l'espace étudiant d'un dossier (affichée sur la fiche). */
  openStudentInvitation(studentId: string): Promise<{ email: string; expiresAt: Date } | null> {
    return this.repository.openStudentInvitation(studentId);
  }

  /**
   * Ferme l'espace étudiant d'un dossier : le compte n'y est plus relié et perd le rôle Étudiant s'il n'est plus
   * l'étudiant d'aucun dossier ; les invitations ouvertes du dossier sont révoquées. Le compte lui-même reste.
   */
  async closeStudentSpace(studentId: string): Promise<void> {
    const role = await this.repository.findRoleByCode('student');
    await this.prisma.tx(async (tx) => {
      const userId = await this.repository.unlinkStudent(tx, studentId);
      await this.repository.revokeStudentPending(studentId, tx);
      if (userId && role) await this.repository.removeRole(tx, userId, role.id);
      await this.audit.log(
        {
          action: 'users.student_space.closed',
          entity: 'student',
          entityId: studentId,
          before: { userId },
        },
        tx,
      );
    });
  }

  private invitationMessage(
    email: string,
    institutionName: string,
    roleName: string,
    token: string,
    student: boolean,
  ) {
    const url = `${this.env.APP_URL}/invitation?token=${token}`;
    return student
      ? studentSpaceInvitationMail(email, institutionName, url)
      : invitationMail(email, institutionName, roleName, url);
  }

  /** Révocation : le lien envoyé ne fonctionne plus. */
  async revoke(id: string): Promise<void> {
    const invitation = await this.repository.findOpen(id);
    if (!invitation)
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Invitation introuvable.');
    await this.repository.revoke(invitation.id);
    await this.audit.log({
      action: 'users.invitation.revoked',
      entity: 'invitation',
      entityId: invitation.id,
      before: { email: invitation.email },
    });
  }

  /** Informations affichées sur la page publique d'acceptation. */
  async preview(token: string): Promise<InvitationPreview> {
    const tokenHash = sha256(token);
    const institutionId = await this.repository.institutionOfToken(tokenHash);
    if (!institutionId) throw INVALID;
    return withTenant(institutionId, async () => {
      const invitation = await this.repository.findByTokenHash(tokenHash);
      if (!invitation || !this.isUsable(invitation)) throw INVALID;
      const user = await this.repository.findUserIdByEmail(invitation.email);
      const staff = invitation.student
        ? null
        : await this.repository.staffIdentityByEmail(invitation.email);
      return {
        institutionName: invitation.institution.name,
        email: invitation.email,
        roleName: invitation.role.name,
        accountExists: Boolean(user),
        holder: invitation.student
          ? { firstName: invitation.student.firstName, lastName: invitation.student.lastName }
          : staff,
        holderKind: invitation.student ? 'student' : staff ? 'staff' : null,
      };
    });
  }

  async accept(input: AcceptInvitationInput): Promise<void> {
    const tokenHash = sha256(input.token);
    const institutionId = await this.repository.institutionOfToken(tokenHash);
    if (!institutionId) throw INVALID;
    // Hachage (coûteux) avant la transaction, pour ne pas la garder ouverte.
    const passwordHash = input.password ? await hashPassword(input.password) : null;

    await withTenant(institutionId, () =>
      this.prisma.tx(async (tx) => {
        const invitation = await this.repository.findByTokenHash(tokenHash, tx);
        if (!invitation || !this.isUsable(invitation)) throw INVALID;
        if (!(await this.repository.markAccepted(tx, invitation.id))) throw INVALID;

        let user = await this.repository.findUserByEmail(tx, invitation.email);
        if (user && (user.status !== 'active' || user.deletedAt)) {
          throw new ApiException(
            HttpStatus.FORBIDDEN,
            'ACCOUNT_DISABLED',
            'Ce compte est désactivé. Contactez votre établissement.',
          );
        }
        if (!user) {
          // Identité reprise du dossier étudiant, sinon de la fiche enseignant ou du personnel.
          const known =
            invitation.student ??
            (await this.repository.staffIdentityByEmail(invitation.email, tx));
          const firstName = known?.firstName ?? input.firstName;
          const lastName = known?.lastName ?? input.lastName;
          const details = [
            ...(!firstName ? [{ path: 'firstName', message: 'Ce champ est obligatoire.' }] : []),
            ...(!lastName ? [{ path: 'lastName', message: 'Ce champ est obligatoire.' }] : []),
            ...(!passwordHash
              ? [{ path: 'password', message: 'Le mot de passe est obligatoire.' }]
              : []),
          ];
          if (details.length > 0 || !firstName || !lastName || !passwordHash) {
            throw new ApiException(
              HttpStatus.BAD_REQUEST,
              'VALIDATION_ERROR',
              'Les données envoyées sont invalides.',
              details,
            );
          }
          user = await this.repository.createUser(tx, {
            email: invitation.email,
            firstName,
            lastName,
            passwordHash,
            passwordChangedAt: new Date(),
            // Le lien a été reçu à cette adresse : elle est donc vérifiée.
            emailVerifiedAt: new Date(),
          });
        }

        await this.repository.ensureMembership(tx, institutionId, user.id, invitation.createdById);
        await this.repository.ensureRole(tx, {
          institutionId,
          userId: user.id,
          roleId: invitation.roleId,
          scopeType: invitation.scopeType,
          scopeId: invitation.scopeId,
          createdById: invitation.createdById,
        });
        if (invitation.studentId) {
          await this.linkStudent(tx, invitation.studentId, user.id);
        } else {
          // Fiche enseignant ou du personnel à la même adresse : reliée au compte (appel, notes, congés).
          await this.repository.linkStaff(tx, invitation.email, user.id);
        }
        await this.audit.log(
          {
            action: 'users.invitation.accepted',
            entity: 'invitation',
            entityId: invitation.id,
            actorUserId: user.id,
            after: {
              userId: user.id,
              roleId: invitation.roleId,
              studentId: invitation.studentId ?? null,
            },
          },
          tx,
        );
      }),
    );
  }

  /**
   * Relie le compte au dossier étudiant de l'invitation. Refus si le compte est déjà celui d'un autre dossier
   * ou si le dossier a reçu un autre compte entre-temps : un dossier n'a qu'un compte, un compte qu'un dossier.
   */
  private async linkStudent(
    tx: Parameters<InvitationRepository['markAccepted']>[0],
    studentId: string,
    userId: string,
  ): Promise<void> {
    const other = await this.repository.studentOfUser(tx, userId);
    if (other && other.id !== studentId) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'ACCOUNT_ALREADY_LINKED',
        'Ce compte est déjà relié à un autre dossier étudiant. Contactez la scolarité.',
      );
    }
    if (other) return;
    if (!(await this.repository.linkStudent(tx, studentId, userId))) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'STUDENT_ALREADY_LINKED',
        'Ce dossier étudiant a déjà un compte en ligne. Contactez la scolarité.',
      );
    }
  }

  private isUsable(invitation: {
    acceptedAt: Date | null;
    revokedAt: Date | null;
    expiresAt: Date;
    role: { deletedAt: Date | null };
  }): boolean {
    return (
      !invitation.acceptedAt &&
      !invitation.revokedAt &&
      invitation.expiresAt > new Date() &&
      !invitation.role.deletedAt
    );
  }
}
