import { Injectable } from '@nestjs/common';
import type { MembershipStatus, Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Order = Record<string, 'asc' | 'desc'>[];
type Client = TenantTransactionClient | PrismaService['db'];

const memberInclude = {
  user: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      status: true,
      mfaEnabledAt: true,
      lastLoginAt: true,
      emailVerifiedAt: true,
    },
  },
} as const;

/**
 * Membres de l'établissement courant : appartenances (user_institutions, RLS), comptes (users, table globale lue
 * seulement à travers une appartenance de l'établissement) et rôles attribués (user_roles, RLS).
 */
@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  private memberWhere(params: {
    q?: string;
    status?: MembershipStatus;
    roleId?: string;
    campusId?: string;
  }): Prisma.UserInstitutionWhereInput {
    const roleFilter: Prisma.UserRoleWhereInput = {
      ...(params.roleId ? { roleId: params.roleId } : {}),
      ...(params.campusId ? { scopeType: 'campus', scopeId: params.campusId } : {}),
    };
    return {
      ...(params.status ? { status: params.status } : {}),
      user: {
        deletedAt: null,
        ...(params.q
          ? {
              OR: [
                { firstName: { contains: params.q, mode: 'insensitive' } },
                { lastName: { contains: params.q, mode: 'insensitive' } },
                { email: { contains: params.q, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(params.roleId || params.campusId ? { userRoles: { some: roleFilter } } : {}),
      },
    };
  }

  async listMembers(params: {
    q?: string;
    status?: MembershipStatus;
    roleId?: string;
    campusId?: string;
    orderBy: Order;
    skip: number;
    take: number;
  }) {
    const where = this.memberWhere(params);
    const [total, rows] = await Promise.all([
      this.prisma.db.userInstitution.count({ where }),
      this.prisma.db.userInstitution.findMany({
        where,
        include: memberInclude,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return { total, rows };
  }

  findMember(userId: string, client: Client = this.prisma.db) {
    return client.userInstitution.findFirst({ where: { userId }, include: memberInclude });
  }

  /** Rôles attribués dans l'établissement courant (user_roles est filtré par la RLS). */
  rolesOf(userIds: string[], client: Client = this.prisma.db) {
    return client.userRole.findMany({
      where: { userId: { in: userIds }, role: { deletedAt: null } },
      include: { role: { select: { id: true, name: true, code: true, isSensitive: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Nombre d'établissements dont le compte est membre (appartenances de tous les établissements). */
  async membershipCount(userId: string): Promise<number> {
    const rows = await this.prisma.db.$queryRaw<{ count: bigint }[]>`
      SELECT educore_user_membership_count(${userId}::uuid) AS count`;
    return Number(rows[0]?.count ?? 0);
  }

  updateUser(userId: string, data: Prisma.UserUpdateInput) {
    return this.prisma.db.user.update({ where: { id: userId }, data });
  }

  setMembershipStatus(userId: string, status: MembershipStatus, client: Client) {
    return client.userInstitution.updateMany({ where: { userId }, data: { status } });
  }

  /** Sessions ouvertes de l'utilisateur dans l'établissement courant (table globale : filtre explicite). */
  sessions(userId: string, institutionId: string) {
    return this.prisma.db.userSession.findMany({
      where: {
        userId,
        activeInstitutionId: institutionId,
        revokedAt: null,
        idleExpiresAt: { gt: new Date() },
        absoluteExpiresAt: { gt: new Date() },
      },
      orderBy: { lastSeenAt: 'desc' },
    });
  }

  findSession(sessionId: string, userId: string, institutionId: string) {
    return this.prisma.db.userSession.findFirst({
      where: { id: sessionId, userId, activeInstitutionId: institutionId, revokedAt: null },
    });
  }

  findRole(roleId: string, client: Client = this.prisma.db) {
    return client.role.findFirst({
      where: { id: roleId, deletedAt: null },
      include: { permissions: { select: { permission: { select: { code: true } } } } },
    });
  }

  findAssignment(id: string, userId: string, client: Client = this.prisma.db) {
    return client.userRole.findFirst({
      where: { id, userId },
      include: { role: { select: { id: true, name: true, code: true } } },
    });
  }

  findSameAssignment(
    userId: string,
    roleId: string,
    scopeType: Prisma.UserRoleWhereInput['scopeType'],
    scopeId: string | null,
    client: Client,
  ) {
    return client.userRole.findFirst({ where: { userId, roleId, scopeType, scopeId } });
  }

  createAssignment(data: Prisma.UserRoleUncheckedCreateInput, client: Client) {
    return client.userRole.create({
      data,
      include: { role: { select: { id: true, name: true, code: true } } },
    });
  }

  deleteAssignment(id: string, client: Client) {
    return client.userRole.delete({ where: { id } });
  }

  /**
   * Verrou de la règle « jamais sans Directeur général » : deux retraits simultanés ne peuvent pas laisser
   * l'établissement sans aucun DG (verrou transactionnel PostgreSQL par établissement).
   */
  async lockAdmins(institutionId: string, tx: TenantTransactionClient): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`educore:admins:${institutionId}`}))`;
  }

  /** Directeurs généraux actifs (rôle institution_admin, appartenance et compte actifs), hors exclusions. */
  activeAdminIds(
    tx: TenantTransactionClient,
    except: { userId?: string; assignmentId?: string } = {},
  ) {
    return tx.userRole
      .findMany({
        where: {
          role: { code: 'institution_admin', deletedAt: null },
          ...(except.assignmentId ? { id: { not: except.assignmentId } } : {}),
          ...(except.userId ? { userId: { not: except.userId } } : {}),
          user: { status: 'active', deletedAt: null, memberships: { some: { status: 'active' } } },
        },
        select: { userId: true },
        distinct: ['userId'],
      })
      .then((rows) => rows.map((r) => r.userId));
  }

  /** Permissions effectives d'un utilisateur dans l'établissement courant (tous ses rôles). */
  async permissionCodes(userId: string, client: Client = this.prisma.db): Promise<Set<string>> {
    const rows = await client.userRole.findMany({
      where: { userId, role: { deletedAt: null } },
      select: {
        role: { select: { permissions: { select: { permission: { select: { code: true } } } } } },
      },
    });
    return new Set(rows.flatMap((r) => r.role.permissions.map((p) => p.permission.code)));
  }

  /** Activité de l'utilisateur dans l'établissement : actions du journal d'audit dont il est l'auteur. */
  async activity(userId: string, institutionId: string, skip: number, take: number) {
    const where: Prisma.AuditLogWhereInput = { institutionId, actorUserId: userId };
    const [total, rows] = await Promise.all([
      this.prisma.db.auditLog.count({ where }),
      this.prisma.db.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
    ]);
    return { total, rows };
  }
}
