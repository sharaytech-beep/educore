import { Injectable } from '@nestjs/common';
import { Prisma, type NumberingReset, type TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

@Injectable()
export class NumberingRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Transaction de numérotation : attente et durée larges, les appels concurrents se mettent en file. */
  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { maxWait: 20_000, timeout: 20_000 });
  }

  list() {
    return this.prisma.db.numberingSequence.findMany();
  }

  find(type: string) {
    return this.prisma.db.numberingSequence.findFirst({ where: { type } });
  }

  upsert(
    institutionId: string,
    type: string,
    data: { prefix: string; format: string; reset: NumberingReset },
    userId: string | null,
  ) {
    return this.prisma.db.numberingSequence.upsert({
      where: { institutionId_type: { institutionId, type } },
      create: { institutionId, type, ...data, createdById: userId },
      update: { ...data, updatedById: userId },
    });
  }

  /**
   * Crée la séquence avec ses valeurs par défaut si elle n'existe pas encore. ON CONFLICT DO NOTHING :
   * un échec d'insertion n'annule pas la transaction de l'appelant (ex. création d'une facture).
   */
  async ensure(
    tx: TenantTransactionClient,
    institutionId: string,
    type: string,
    defaults: { prefix: string; format: string; reset: NumberingReset },
  ) {
    await tx.$executeRaw`
      INSERT INTO numbering_sequences (institution_id, type, prefix, format, reset, updated_at)
      VALUES (${institutionId}::uuid, ${type}, ${defaults.prefix}, ${defaults.format},
              ${defaults.reset}::"NumberingReset", now())
      ON CONFLICT (institution_id, type) DO NOTHING`;
    return tx.numberingSequence.findFirstOrThrow({ where: { type } });
  }

  /**
   * Incrément atomique : la ligne du compteur est verrouillée jusqu'à la fin de la transaction ;
   * deux appels simultanés obtiennent donc deux valeurs différentes, et une transaction annulée ne
   * consomme aucun numéro.
   */
  async increment(
    tx: TenantTransactionClient,
    institutionId: string,
    sequenceId: string,
    periodKey: string,
  ): Promise<number> {
    const rows = await tx.$queryRaw<{ value: number }[]>(Prisma.sql`
      INSERT INTO numbering_counters (institution_id, sequence_id, period_key, value)
      VALUES (${institutionId}::uuid, ${sequenceId}::uuid, ${periodKey}, 1)
      ON CONFLICT (sequence_id, period_key)
      DO UPDATE SET value = numbering_counters.value + 1, updated_at = now()
      RETURNING value`);
    const value = rows[0]?.value;
    if (value === undefined) throw new Error('Compteur de numérotation indisponible.');
    return Number(value);
  }

  async counterValue(sequenceId: string, periodKey: string): Promise<number> {
    const row = await this.prisma.db.numberingCounter.findFirst({
      where: { sequenceId, periodKey },
      select: { value: true },
    });
    return row?.value ?? 0;
  }
}
