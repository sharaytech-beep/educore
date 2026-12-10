import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/**
 * Table institutions : globale (pas de RLS), donc chaque accès est filtré explicitement sur l'établissement
 * courant transmis par le service.
 */
@Injectable()
export class SettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(institutionId: string) {
    return this.prisma.db.institution.findFirst({ where: { id: institutionId, deletedAt: null } });
  }

  update(institutionId: string, data: Prisma.InstitutionUncheckedUpdateInput) {
    return this.prisma.db.institution.update({ where: { id: institutionId }, data });
  }

  /** Fuseau horaire de l'établissement (numérotation, dates d'affichage). */
  async timezone(
    institutionId: string,
    client?: Pick<TenantTransactionClient, 'institution'>,
  ): Promise<string> {
    const row = await (client ?? this.prisma.db).institution.findFirst({
      where: { id: institutionId },
      select: { timezone: true },
    });
    return row?.timezone ?? 'Africa/Dakar';
  }
}
