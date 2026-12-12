import { HttpStatus, Injectable } from '@nestjs/common';
import type { MembershipStatus, UserRole } from '@educore/database';
import {
  auditActionLabel,
  type AssignRoleInput,
  type AuditLogDto,
  type ListQuery,
  type PaginatedResult,
  type UpdateUserInput,
  type UserDetail,
  type UserListItem,
  type UserListQuery,
  type UserRoleDto,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { SessionService } from '../../core/auth/session.service';
import {
  conflict,
  currentInstitutionId,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
} from '../../core/common';
import { requireContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { StructureService } from '../academics/structure.service';
import { SitesService } from '../institution/sites.service';
import { UsersEvents } from './users.events';
import { UsersRepository } from './users.repository';

type Member = NonNullable<Awaited<ReturnType<UsersRepository['findMember']>>>;
type Assignment = UserRole & {
  role: { id: string; name: string; code: string | null; isSensitive: boolean };
};

const SORTS: Record<string, string> = {
  lastName: 'user.lastName',
  firstName: 'user.firstName',
  email: 'user.email',
  lastLoginAt: 'user.lastLoginAt',
  memberSince: 'createdAt',
};

/** Tri sur les champs du compte : `{ user: { lastName: 'asc' } }`. */
function memberOrder(sort: string | undefined) {
  const order = orderByFrom(sort, Object.keys(SORTS), [{ lastName: 'asc' }, { firstName: 'asc' }]);
  return order.map((entry) => {
    const [field, direction] = Object.entries(entry)[0]!;
    const path = SORTS[field] ?? field;
    return path.startsWith('user.')
      ? { user: { [path.slice(5)]: direction } }
      : { [path]: direction };
  });
}

const SELF_ACTION = () =>
  conflict('SELF_ACTION', 'Vous ne pouvez pas effectuer cette action sur votre propre compte.');

const LAST_ADMIN = () =>
  conflict(
    'LAST_ADMIN',
    "L'établissement doit garder au moins un directeur général actif. Nommez-en un autre d'abord.",
  );

/**
 * Administration des membres de l'établissement (PRD §3, module 03). Jamais de suppression d'un compte :
 * on désactive l'appartenance. Règles : pas d'escalade de privilèges, jamais sans directeur général actif,
 * chaque changement de rôle audité.
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly repository: UsersRepository,
    private readonly sites: SitesService,
    private readonly structure: StructureService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async list(query: UserListQuery): Promise<PaginatedResult<UserListItem>> {
    const { total, rows } = await this.repository.listMembers({
      q: query.q,
      status: query.status,
      roleId: query.roleId,
      campusId: query.campusId,
      orderBy: memberOrder(query.sort) as never,
      ...skipTake(query),
    });
    return paginated(await this.toItems(rows), total, query);
  }

  /** Liste complète filtrée, pour l'export Excel (limitée par l'appelant). */
  async listAll(query: UserListQuery, limit: number) {
    const { total, rows } = await this.repository.listMembers({
      q: query.q,
      status: query.status,
      roleId: query.roleId,
      campusId: query.campusId,
      orderBy: memberOrder(query.sort) as never,
      skip: 0,
      take: limit,
    });
    return { total, items: await this.toItems(rows) };
  }

  async get(userId: string): Promise<UserDetail> {
    const member = await this.member(userId);
    const institutionId = currentInstitutionId();
    const [[item], sessions, memberships] = await Promise.all([
      this.toItems([member]),
      this.repository.sessions(userId, institutionId),
      this.repository.membershipCount(userId),
    ]);
    const currentSession = requireContext().sessionId;
    return {
      ...item!,
      emailVerified: member.user.emailVerifiedAt !== null,
      sharedAccount: memberships > 1,
      sessions: sessions.map((s) => ({
        id: s.id,
        createdAt: s.createdAt.toISOString(),
        lastSeenAt: s.lastSeenAt.toISOString(),
        ip: s.ip,
        userAgent: s.userAgent,
        current: s.id === currentSession,
      })),
    };
  }

  /**
   * Nom et prénom. Un compte partagé avec un autre établissement n'est pas modifiable ici : l'identité d'une
   * personne n'appartient pas à un seul établissement (elle la modifie elle-même dans « Mon compte »).
   */
  async update(userId: string, input: UpdateUserInput): Promise<UserDetail> {
    const member = await this.member(userId);
    if ((await this.repository.membershipCount(userId)) > 1) {
      throw conflict(
        'SHARED_ACCOUNT',
        'Ce compte appartient aussi à un autre établissement : seule la personne peut modifier son nom.',
      );
    }
    const data = {
      ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
      ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
    };
    if (Object.keys(data).length > 0) {
      await this.repository.updateUser(userId, data);
      await this.audit.log({
        action: UsersEvents.userUpdated,
        entity: 'user',
        entityId: userId,
        before: { firstName: member.user.firstName, lastName: member.user.lastName },
        after: data,
      });
    }
    return this.get(userId);
  }

  async setActive(userId: string, active: boolean): Promise<UserDetail> {
    if (userId === requireContext().userId) throw SELF_ACTION();
    const institutionId = currentInstitutionId();
    const status: MembershipStatus = active ? 'active' : 'disabled';
    const before = await this.member(userId);
    if (before.status === status) return this.get(userId);

    await this.repository.tx(async (tx) => {
      if (!active) {
        await this.repository.lockAdmins(institutionId, tx);
        const wasAdmin = (await this.repository.activeAdminIds(tx)).includes(userId);
        if (wasAdmin && (await this.repository.activeAdminIds(tx, { userId })).length === 0) {
          throw LAST_ADMIN();
        }
      }
      await this.repository.setMembershipStatus(userId, status, tx);
      await this.audit.log(
        {
          action: active ? UsersEvents.userActivated : UsersEvents.userDeactivated,
          entity: 'user',
          entityId: userId,
          before: { status: before.status },
          after: { status },
        },
        tx,
      );
    });
    // Effet immédiat : ses sessions ouvertes dans l'établissement sont fermées.
    if (!active) {
      for (const s of await this.repository.sessions(userId, institutionId)) {
        await this.sessions.revoke(s.id, 'membership_disabled');
      }
    }
    return this.get(userId);
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    await this.member(userId);
    const institutionId = currentInstitutionId();
    const session = await this.repository.findSession(sessionId, userId, institutionId);
    if (!session) throw notFound('Session introuvable.');
    await this.sessions.revoke(session.id, 'revoked_by_admin');
    await this.audit.log({
      action: UsersEvents.sessionRevoked,
      entity: 'session',
      entityId: session.id,
      after: { userId },
    });
  }

  async revokeAllSessions(userId: string): Promise<number> {
    await this.member(userId);
    const institutionId = currentInstitutionId();
    const current = requireContext().sessionId;
    const sessions = (await this.repository.sessions(userId, institutionId)).filter(
      (s) => s.id !== current,
    );
    for (const s of sessions) await this.sessions.revoke(s.id, 'revoked_by_admin');
    if (sessions.length > 0) {
      await this.audit.log({
        action: UsersEvents.sessionRevoked,
        entity: 'session',
        entityId: null,
        after: { userId, count: sessions.length },
      });
    }
    return sessions.length;
  }

  /**
   * Attribution d'un rôle. Le titulaire de roles.assignment.manage (directeur général) attribue tous les rôles
   * de l'établissement à autrui (PERMISSIONS.md §1) ; personne ne s'attribue une permission qu'il n'a pas.
   */
  async assignRole(userId: string, input: AssignRoleInput): Promise<UserDetail> {
    const member = await this.member(userId);
    if (member.status === 'disabled') {
      throw conflict('USER_DISABLED', 'Réactivez ce compte avant de lui attribuer un rôle.');
    }
    const role = await this.repository.findRole(input.roleId);
    if (!role) throw notFound('Rôle introuvable.');
    await this.checkScope(input.scopeType, input.scopeId ?? null);

    const ctx = requireContext();
    if (userId === ctx.userId) {
      const missing = role.permissions
        .map((p) => p.permission.code)
        .filter((code) => !ctx.permissions?.has(code));
      if (missing.length > 0) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'ROLE_ESCALATION',
          "Vous ne pouvez pas vous attribuer un rôle qui donne des droits que vous n'avez pas.",
          { permissions: missing },
        );
      }
    }

    const institutionId = currentInstitutionId();
    const scopeId = input.scopeType === 'institution' ? null : (input.scopeId ?? null);
    await this.repository.tx(async (tx) => {
      if (await this.repository.findSameAssignment(userId, role.id, input.scopeType, scopeId, tx)) {
        throw conflict('ROLE_ALREADY_ASSIGNED', 'Ce rôle est déjà attribué avec cette portée.');
      }
      const assignment = await this.repository.createAssignment(
        {
          institutionId,
          userId,
          roleId: role.id,
          scopeType: input.scopeType,
          scopeId,
          createdById: ctx.userId ?? null,
        },
        tx,
      );
      await this.audit.log(
        {
          action: UsersEvents.roleAssigned,
          entity: 'user',
          entityId: userId,
          after: { roleId: role.id, roleName: role.name, scopeType: input.scopeType, scopeId },
        },
        tx,
      );
      return assignment;
    });
    return this.get(userId);
  }

  async removeRole(userId: string, assignmentId: string): Promise<UserDetail> {
    await this.member(userId);
    const institutionId = currentInstitutionId();
    await this.repository.tx(async (tx) => {
      const assignment = await this.repository.findAssignment(assignmentId, userId, tx);
      if (!assignment) throw notFound('Attribution introuvable.');
      if (assignment.role.code === 'institution_admin') {
        await this.repository.lockAdmins(institutionId, tx);
        const remaining = await this.repository.activeAdminIds(tx, { assignmentId });
        if (remaining.length === 0) throw LAST_ADMIN();
      }
      await this.repository.deleteAssignment(assignment.id, tx);
      await this.audit.log(
        {
          action: UsersEvents.roleRemoved,
          entity: 'user',
          entityId: userId,
          before: {
            roleId: assignment.role.id,
            roleName: assignment.role.name,
            scopeType: assignment.scopeType,
            scopeId: assignment.scopeId,
          },
        },
        tx,
      );
    });
    return this.get(userId);
  }

  async activity(userId: string, query: ListQuery): Promise<PaginatedResult<AuditLogDto>> {
    const member = await this.member(userId);
    const { skip, take } = skipTake(query);
    const { total, rows } = await this.repository.activity(
      userId,
      currentInstitutionId(),
      skip,
      take,
    );
    const actor = { id: userId, name: `${member.user.firstName} ${member.user.lastName}` };
    return paginated(
      rows.map((r) => ({
        id: r.id,
        action: r.action,
        label: auditActionLabel(r.action),
        entityType: r.entityType,
        entityId: r.entityId,
        actor,
        before: r.before,
        after: r.after,
        ip: r.ip,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      query,
    );
  }

  // ─── Outils ───

  /** Membre de l'établissement courant ; un utilisateur d'un autre établissement donne 404 (isolation). */
  private async member(userId: string): Promise<Member> {
    const member = await this.repository.findMember(userId);
    if (!member || member.user === null) throw notFound('Utilisateur introuvable.');
    return member;
  }

  private async checkScope(scopeType: AssignRoleInput['scopeType'], scopeId: string | null) {
    if (scopeType === 'institution') return;
    if (scopeType === 'class') {
      if (!scopeId || !(await this.structure.classExists(scopeId)))
        throw notFound('Classe introuvable dans cet établissement.');
      return;
    }
    const names = await this.sites.scopeNames(
      scopeType === 'campus' && scopeId ? [scopeId] : [],
      scopeType === 'department' && scopeId ? [scopeId] : [],
    );
    if (!scopeId || !names.has(scopeId))
      throw notFound('Portée introuvable dans cet établissement.');
  }

  private async toItems(rows: Member[]): Promise<UserListItem[]> {
    if (rows.length === 0) return [];
    const assignments = (await this.repository.rolesOf(rows.map((r) => r.userId))) as Assignment[];
    const ids = (type: string) =>
      assignments.filter((a) => a.scopeType === type && a.scopeId).map((a) => a.scopeId!);
    const [siteNames, classNames] = await Promise.all([
      this.sites.scopeNames(ids('campus'), ids('department')),
      this.structure.classNames(ids('class')),
    ]);
    const names = new Map([...siteNames, ...classNames]);
    const byUser = new Map<string, UserRoleDto[]>();
    // Code par e-mail à chaque connexion (D-84) : comptes ayant au moins un rôle sensible.
    const sensitive = new Set(assignments.filter((a) => a.role.isSensitive).map((a) => a.userId));
    for (const a of assignments) {
      const list = byUser.get(a.userId) ?? [];
      list.push({
        id: a.id,
        roleId: a.role.id,
        roleName: a.role.name,
        roleCode: a.role.code,
        scopeType: a.scopeType,
        scopeId: a.scopeId,
        scopeLabel: a.scopeId ? (names.get(a.scopeId) ?? null) : null,
      });
      byUser.set(a.userId, list);
    }
    return rows.map((r) => ({
      id: r.user.id,
      firstName: r.user.firstName,
      lastName: r.user.lastName,
      email: r.user.email,
      status: r.user.status === 'disabled' ? 'disabled' : r.status,
      roles: byUser.get(r.userId) ?? [],
      mfaEnabled: sensitive.has(r.userId),
      lastLoginAt: r.user.lastLoginAt?.toISOString() ?? null,
      memberSince: r.createdAt.toISOString(),
    }));
  }
}
