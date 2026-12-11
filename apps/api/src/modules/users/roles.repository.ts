import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient | PrismaService['db'];

/** Rôles de l'établissement courant et leurs permissions (tables roles, role_permissions : RLS). */
@Injectable()
export class RolesRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  list() {
    return this.prisma.db.role.findMany({
      where: { deletedAt: null },
      include: { _count: { select: { permissions: true } } },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
  }

  /** Nombre de membres actifs par rôle (personnes distinctes). */
  async memberCounts(): Promise<Map<string, number>> {
    const rows = await this.prisma.db.userRole.findMany({
      where: { role: { deletedAt: null }, user: { memberships: { some: { status: 'active' } } } },
      select: { roleId: true, userId: true },
      distinct: ['roleId', 'userId'],
    });
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.roleId, (counts.get(r.roleId) ?? 0) + 1);
    return counts;
  }

  find(id: string, client: Client = this.prisma.db) {
    return client.role.findFirst({
      where: { id, deletedAt: null },
      include: {
        permissions: { select: { permission: { select: { id: true, code: true } } } },
        _count: { select: { permissions: true } },
      },
    });
  }

  permissionIds(codes: string[], client: Client = this.prisma.db) {
    return client.permission.findMany({
      where: { code: { in: codes } },
      select: { id: true, code: true },
    });
  }

  create(data: Prisma.RoleUncheckedCreateInput, client: Client) {
    return client.role.create({ data });
  }

  update(id: string, data: Prisma.RoleUncheckedUpdateInput, client: Client = this.prisma.db) {
    return client.role.update({ where: { id }, data });
  }

  async replacePermissions(
    institutionId: string,
    roleId: string,
    permissions: Array<{ id: string }>,
    client: Client,
  ): Promise<void> {
    await client.rolePermission.deleteMany({ where: { roleId } });
    if (permissions.length > 0) {
      await client.rolePermission.createMany({
        data: permissions.map((p) => ({ institutionId, roleId, permissionId: p.id })),
      });
    }
  }

  /** Le rôle est-il attribué (même à un compte désactivé) ? */
  async inUse(roleId: string, client: Client = this.prisma.db): Promise<boolean> {
    return (await client.userRole.count({ where: { roleId } })) > 0;
  }

  async pendingInvitations(roleId: string, client: Client = this.prisma.db): Promise<number> {
    return client.invitation.count({
      where: { roleId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    });
  }

  /** Le rôle est-il détenu par cet utilisateur ? (modifier son propre rôle = s'attribuer des droits) */
  async heldBy(roleId: string, userId: string, client: Client = this.prisma.db): Promise<boolean> {
    return (await client.userRole.count({ where: { roleId, userId } })) > 0;
  }
}
