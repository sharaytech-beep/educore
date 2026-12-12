import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { currentInstitutionId } from '../../core/common';
import { PrismaService } from '../../core/database/prisma.service';

/** Cache des indicateurs coûteux (D-80) : lecture si encore valable, écriture par remplacement. */
@Injectable()
export class ReportingRepository {
  constructor(private readonly prisma: PrismaService) {}

  async cached(key: string) {
    return this.prisma.db.reportCache.findFirst({
      where: { key, expiresAt: { gt: new Date() } },
      select: { payload: true, computedAt: true },
    });
  }

  async store(key: string, payload: Prisma.InputJsonValue, durationMs: number, ttlMs: number) {
    const institutionId = currentInstitutionId();
    const computedAt = new Date();
    const expiresAt = new Date(computedAt.getTime() + ttlMs);
    await this.prisma.db.reportCache.upsert({
      where: { institutionId_key: { institutionId, key } },
      create: { institutionId, key, payload, durationMs, computedAt, expiresAt },
      update: { payload, durationMs, computedAt, expiresAt },
    });
  }

  /** Purge des entrées périmées depuis plus d'une heure (appelée de temps en temps à l'écriture). */
  purge() {
    return this.prisma.db.reportCache.deleteMany({
      where: { expiresAt: { lt: new Date(Date.now() - 3600_000) } },
    });
  }
}
