import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../database/prisma.service';

type Client = TenantTransactionClient | PrismaService['db'];

/** Invitations et appartenances (tables d'établissement : contexte requis). */
@Injectable()
export class InvitationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Établissement d'une invitation, via la fonction d'accès contrôlé (avant tout contexte). */
  async institutionOfToken(tokenHash: string): Promise<string | null> {
    const rows = await this.prisma.db.$queryRaw<{ id: string | null }[]>`
      SELECT educore_invitation_institution(${tokenHash}) AS id`;
    return rows[0]?.id ?? null;
  }

  findByTokenHash(tokenHash: string, client: Client = this.prisma.db) {
    return client.invitation.findFirst({
      where: { tokenHash },
      include: {
        role: { select: { id: true, name: true, deletedAt: true } },
        institution: { select: { name: true } },
        student: { select: { firstName: true, lastName: true } },
      },
    });
  }

  /** Rôle par défaut de l'établissement courant (ex. `student`). */
  findRoleByCode(code: string) {
    return this.prisma.db.role.findFirst({ where: { code, deletedAt: null } });
  }

  /** Révoque les invitations encore ouvertes d'un dossier étudiant. */
  revokeStudentPending(studentId: string, client: Client = this.prisma.db) {
    return client.invitation.updateMany({
      where: { studentId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Invitation ouverte et valable d'un dossier étudiant (affichée sur la fiche). */
  openStudentInvitation(studentId: string) {
    return this.prisma.db.invitation.findFirst({
      where: { studentId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { email: true, expiresAt: true },
    });
  }

  /** Détache le compte du dossier ; renvoie le compte détaché (null s'il n'y en avait pas). */
  async unlinkStudent(tx: TenantTransactionClient, studentId: string): Promise<string | null> {
    const row = await tx.student.findFirst({
      where: { id: studentId, deletedAt: null },
      select: { userId: true },
    });
    if (!row?.userId) return null;
    await tx.student.updateMany({ where: { id: studentId }, data: { userId: null } });
    return row.userId;
  }

  /** Retire un rôle au compte, s'il n'est plus l'étudiant d'aucun dossier de l'établissement. */
  async removeRole(tx: TenantTransactionClient, userId: string, roleId: string) {
    const still = await tx.student.findFirst({
      where: { userId, deletedAt: null },
      select: { id: true },
    });
    if (still) return;
    await tx.userRole.deleteMany({ where: { userId, roleId } });
  }

  findRole(roleId: string) {
    return this.prisma.db.role.findFirst({ where: { id: roleId, deletedAt: null } });
  }

  async rolePermissionCodes(roleId: string): Promise<string[]> {
    const rows = await this.prisma.db.rolePermission.findMany({
      where: { roleId },
      select: { permission: { select: { code: true } } },
    });
    return rows.map((r) => r.permission.code);
  }

  findInstitution(id: string) {
    return this.prisma.db.institution.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
  }

  findUserIdByEmail(email: string) {
    return this.prisma.db.user.findUnique({ where: { email }, select: { id: true } });
  }

  findMembership(userId: string) {
    return this.prisma.db.userInstitution.findFirst({ where: { userId } });
  }

  revokePending(email: string) {
    return this.prisma.db.invitation.updateMany({
      where: { email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  create(data: Prisma.InvitationUncheckedCreateInput) {
    return this.prisma.db.invitation.create({ data });
  }

  /** Invitation encore ouverte (ni acceptée ni révoquée) de l'établissement courant. */
  findOpen(id: string) {
    return this.prisma.db.invitation.findFirst({
      where: { id, acceptedAt: null, revokedAt: null },
      include: { role: { select: { id: true, name: true, deletedAt: true } } },
    });
  }

  renew(id: string, tokenHash: string, expiresAt: Date) {
    return this.prisma.db.invitation.update({ where: { id }, data: { tokenHash, expiresAt } });
  }

  revoke(id: string) {
    return this.prisma.db.invitation.updateMany({ where: { id }, data: { revokedAt: new Date() } });
  }

  /** Marque l'invitation acceptée ; false si elle l'a déjà été (acceptations simultanées). */
  async markAccepted(tx: TenantTransactionClient, id: string): Promise<boolean> {
    const result = await tx.invitation.updateMany({
      where: { id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date() },
    });
    return result.count === 1;
  }

  /** Dossier étudiant déjà relié à ce compte dans l'établissement courant. */
  studentOfUser(tx: TenantTransactionClient, userId: string) {
    return tx.student.findFirst({ where: { userId, deletedAt: null }, select: { id: true } });
  }

  /** Relie le compte au dossier s'il n'en a pas encore ; false sinon. */
  async linkStudent(tx: TenantTransactionClient, studentId: string, userId: string) {
    const result = await tx.student.updateMany({
      where: { id: studentId, userId: null, deletedAt: null },
      data: { userId },
    });
    return result.count === 1;
  }

  /**
   * Fiche enseignant, sinon fiche du personnel, enregistrée à cette adresse dans l'établissement courant :
   * la personne invitée n'a pas à ressaisir le nom que l'établissement connaît déjà.
   */
  async staffIdentityByEmail(
    email: string,
    client: Client = this.prisma.db,
  ): Promise<{ firstName: string; lastName: string } | null> {
    const where = { email: { equals: email, mode: 'insensitive' as const }, deletedAt: null };
    const select = { firstName: true, lastName: true };
    const orderBy = { createdAt: 'asc' as const };
    return (
      (await client.teacher.findFirst({ where, select, orderBy })) ??
      (await client.employee.findFirst({ where, select, orderBy }))
    );
  }

  /** Relie le nouveau compte aux fiches enseignant et personnel de la même adresse qui n'en ont pas encore. */
  async linkStaff(tx: TenantTransactionClient, email: string, userId: string): Promise<void> {
    const where = {
      email: { equals: email, mode: 'insensitive' as const },
      userId: null,
      deletedAt: null,
    };
    await tx.teacher.updateMany({ where, data: { userId } });
    await tx.employee.updateMany({ where, data: { userId } });
  }

  findUserByEmail(tx: TenantTransactionClient, email: string) {
    return tx.user.findUnique({ where: { email } });
  }

  createUser(tx: TenantTransactionClient, data: Prisma.UserCreateInput) {
    return tx.user.create({ data });
  }

  async ensureMembership(
    tx: TenantTransactionClient,
    institutionId: string,
    userId: string,
    createdById: string | null,
  ) {
    const existing = await tx.userInstitution.findFirst({ where: { userId } });
    if (existing) {
      return tx.userInstitution.update({ where: { id: existing.id }, data: { status: 'active' } });
    }
    return tx.userInstitution.create({
      data: { institutionId, userId, status: 'active', createdById },
    });
  }

  async ensureRole(
    tx: TenantTransactionClient,
    data: {
      institutionId: string;
      userId: string;
      roleId: string;
      scopeType: Prisma.UserRoleUncheckedCreateInput['scopeType'];
      scopeId: string | null;
      createdById: string | null;
    },
  ) {
    const existing = await tx.userRole.findFirst({
      where: {
        userId: data.userId,
        roleId: data.roleId,
        scopeType: data.scopeType,
        scopeId: data.scopeId,
      },
    });
    return existing ?? tx.userRole.create({ data });
  }
}
