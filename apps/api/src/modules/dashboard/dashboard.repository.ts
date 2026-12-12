import { Injectable } from '@nestjs/common';
import { currentInstitutionId } from '../../core/common';
import { PrismaService } from '../../core/database/prisma.service';

@Injectable()
export class DashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Dernières opérations administratives de l'établissement (journal d'audit), avec leur auteur. */
  async recentAudit(take: number) {
    const rows = await this.prisma.db.auditLog.findMany({
      where: { institutionId: currentInstitutionId() },
      orderBy: { createdAt: 'desc' },
      take,
      select: { id: true, action: true, createdAt: true, actorUserId: true },
    });
    const actorIds = [
      ...new Set(rows.map((r) => r.actorUserId).filter((id): id is string => !!id)),
    ];
    const actors = actorIds.length
      ? await this.prisma.db.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const names = new Map(actors.map((a) => [a.id, `${a.firstName} ${a.lastName}`]));
    return rows.map((r) => ({
      ...r,
      actor: r.actorUserId ? (names.get(r.actorUserId) ?? null) : null,
    }));
  }

  async layout(userId: string): Promise<string[] | null> {
    const row = await this.prisma.db.dashboardLayout.findFirst({
      where: { userId },
      select: { widgets: true },
    });
    return row?.widgets ?? null;
  }

  async saveLayout(userId: string, widgets: string[]) {
    const institutionId = currentInstitutionId();
    await this.prisma.db.dashboardLayout.upsert({
      where: { institutionId_userId: { institutionId, userId } },
      create: { institutionId, userId, widgets },
      update: { widgets },
    });
  }

  async resetLayout(userId: string) {
    await this.prisma.db.dashboardLayout.deleteMany({ where: { userId } });
  }
}
