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
    params: { skip: number; take: number; q?: string; desc: boolean },
  ) {
    const where: Prisma.AuditLogWhereInput = {
      institutionId,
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
}
