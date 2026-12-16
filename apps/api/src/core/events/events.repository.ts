import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../database/prisma.service';

export interface ClaimedEvent {
  id: string;
  institution_id: string;
  type: string;
  payload: unknown;
  actor_user_id: string | null;
  occurred_at: Date;
  attempts: number;
}

@Injectable()
export class EventsRepository {
  constructor(private readonly prisma: PrismaService) {}

  insert(
    tx: TenantTransactionClient,
    data: {
      institutionId: string;
      type: string;
      payload: Prisma.InputJsonValue;
      actorUserId: string | null;
    },
  ) {
    return tx.domainEvent.create({ data });
  }

  /** Réserve des événements à distribuer, tous établissements confondus (fonction SECURITY DEFINER). */
  claim(limit: number, lockSeconds: number): Promise<ClaimedEvent[]> {
    return this.prisma.db.$queryRaw<ClaimedEvent[]>`
      SELECT * FROM educore_claim_domain_events(${limit}::int, ${lockSeconds}::int)`;
  }

  /** Transaction d'un abonné : jusqu'à 50 s (sous la réservation de 60 s), certains recopient beaucoup de lignes. */
  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { maxWait: 10_000, timeout: 50_000 });
  }

  async delivered(
    tx: TenantTransactionClient,
    eventId: string,
    consumer: string,
  ): Promise<boolean> {
    const row = await tx.domainEventDelivery.findUnique({
      where: { eventId_consumer: { eventId, consumer } },
    });
    return row !== null;
  }

  recordDelivery(
    tx: TenantTransactionClient,
    institutionId: string,
    eventId: string,
    consumer: string,
  ) {
    return tx.domainEventDelivery.create({ data: { institutionId, eventId, consumer } });
  }

  markProcessed(eventId: string) {
    return this.prisma.db.domainEvent.update({
      where: { id: eventId },
      data: { processedAt: new Date(), lockedUntil: null, lastError: null },
    });
  }

  markFailed(eventId: string, error: string, retryAt: Date) {
    return this.prisma.db.domainEvent.update({
      where: { id: eventId },
      data: { lockedUntil: null, lastError: error.slice(0, 2000), nextAttemptAt: retryAt },
    });
  }
}
