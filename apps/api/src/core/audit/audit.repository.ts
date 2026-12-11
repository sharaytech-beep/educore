import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../database/prisma.service';

export type AuditClient = Pick<TenantTransactionClient, 'auditLog' | 'activityLog'>;

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** createMany (sans RETURNING) : un événement de plateforme ne doit pas avoir à être relu sous la RLS. */
  async insertAudit(
    data: Prisma.AuditLogUncheckedCreateInput,
    client?: AuditClient,
  ): Promise<void> {
    await (client ?? this.prisma.db).auditLog.createMany({ data: [data] });
  }

  async insertActivity(data: Prisma.ActivityLogUncheckedCreateInput): Promise<void> {
    await this.prisma.db.activityLog.createMany({ data: [data] });
  }

  async list(
    institutionId: string,
    params: {
      skip: number;
      take: number;
      q?: string;
      desc: boolean;
      actorUserId?: string;
      action?: string;
      entityType?: string;
      from?: Date;
      to?: Date;
    },
  ) {
    const where: Prisma.AuditLogWhereInput = {
      institutionId,
      ...(params.actorUserId ? { actorUserId: params.actorUserId } : {}),
      ...(params.action ? { action: { startsWith: params.action } } : {}),
      ...(params.entityType ? { entityType: params.entityType } : {}),
      ...(params.from || params.to
        ? {
            createdAt: {
              ...(params.from ? { gte: params.from } : {}),
              ...(params.to ? { lt: params.to } : {}),
            },
          }
        : {}),
      ...(params.q
        ? {
            OR: [
              { action: { contains: params.q, mode: 'insensitive' } },
              { entityType: { contains: params.q, mode: 'insensitive' } },
              { entityId: params.q },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.auditLog.count({ where }),
      this.prisma.db.auditLog.findMany({
        where,
        orderBy: { createdAt: params.desc ? 'desc' : 'asc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return { total, rows };
  }

  /** Noms des auteurs cités dans le journal (comptes lus par identifiant seulement). */
  async actorNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const users = await this.prisma.db.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, firstName: true, lastName: true },
    });
    return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
  }
}
