import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { currentInstitutionId } from '../common';
import { currentContext, runWithContext } from '../context/request-context';
import { EventsRepository } from './events.repository';

/** Événement tel que le reçoit un abonné. */
export interface DomainEventEnvelope<P = unknown> {
  id: string;
  institutionId: string;
  type: string;
  payload: P;
  actorUserId: string | null;
  occurredAt: Date;
}

/**
 * Abonné : traite l'événement dans une transaction de l'établissement de l'événement. Sa trace de traitement est
 * écrite dans la même transaction : il ne traite jamais deux fois le même événement.
 */
export type DomainEventHandler<P = unknown> = (
  event: DomainEventEnvelope<P>,
  tx: TenantTransactionClient,
) => Promise<void>;

const MAX_ATTEMPTS = 10;

/**
 * Événements métier (D-09) : outbox écrite dans la transaction de l'opération, puis distribution aux abonnés par
 * réservation en base (FOR UPDATE SKIP LOCKED) : fiable sans Redis, sûre avec plusieurs instances de l'API.
 */
@Injectable()
export class DomainEventsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DomainEventsService.name);
  private readonly handlers = new Map<string, { consumer: string; handle: DomainEventHandler }[]>();
  private timer?: NodeJS.Timeout;
  private running?: Promise<number>;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly repository: EventsRepository,
  ) {}

  /** Enregistre un abonné (appelé dans onModuleInit du module consommateur). `consumer` : nom stable et unique. */
  subscribe<P>(type: string, consumer: string, handle: DomainEventHandler<P>): void {
    const list = this.handlers.get(type) ?? [];
    if (list.some((h) => h.consumer === consumer)) return;
    list.push({ consumer, handle: handle as DomainEventHandler });
    this.handlers.set(type, list);
  }

  /** Publie un événement dans la transaction de l'opération : rien n'est émis si elle est annulée. */
  async publish(tx: TenantTransactionClient, type: string, payload: object): Promise<string> {
    const row = await this.repository.insert(tx, {
      institutionId: currentInstitutionId(),
      type,
      payload: payload as Prisma.InputJsonValue,
      actorUserId: currentContext().userId ?? null,
    });
    if (this.env.EVENTS_POLL_MS > 0) {
      // Distribution rapide après le COMMIT ; la boucle périodique rattrape les cas où il n'est pas encore fait.
      setTimeout(() => void this.drain().catch(() => undefined), 50).unref();
    }
    return row.id;
  }

  onApplicationBootstrap(): void {
    if (this.env.EVENTS_POLL_MS <= 0) return;
    this.timer = setInterval(
      () => void this.drain().catch(() => undefined),
      this.env.EVENTS_POLL_MS,
    );
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Distribue les événements en attente ; renvoie le nombre d'événements traités (utilisé par les tests). */
  drain(): Promise<number> {
    this.running ??= this.process().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async process(): Promise<number> {
    let done = 0;
    for (;;) {
      const batch = await this.repository.claim(20, 60);
      if (batch.length === 0) return done;
      for (const row of batch) {
        const event: DomainEventEnvelope = {
          id: row.id,
          institutionId: row.institution_id,
          type: row.type,
          payload: row.payload,
          actorUserId: row.actor_user_id,
          occurredAt: row.occurred_at,
        };
        await runWithContext(
          { institutionId: event.institutionId, userId: event.actorUserId ?? undefined },
          () => this.deliver(event, row.attempts),
        );
        done += 1;
      }
    }
  }

  private async deliver(event: DomainEventEnvelope, attempts: number): Promise<void> {
    try {
      for (const { consumer, handle } of this.handlers.get(event.type) ?? []) {
        await this.repository.tx(async (tx) => {
          if (await this.repository.delivered(tx, event.id, consumer)) return;
          await handle(event, tx);
          await this.repository.recordDelivery(tx, event.institutionId, event.id, consumer);
        });
      }
      await this.repository.markProcessed(event.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // Reprise avec attente croissante (30 s, 1 min, 2 min… jusqu'à 1 h) ; au-delà de 10 essais, reste en erreur.
      const delay = Math.min(30_000 * 2 ** (attempts - 1), 3_600_000);
      const retryAt =
        attempts >= MAX_ATTEMPTS ? new Date('9999-12-31T00:00:00Z') : new Date(Date.now() + delay);
      await this.repository.markFailed(event.id, message, retryAt);
      this.logger.error(`Événement ${event.type} (${event.id}) en échec : ${message}`);
    }
  }
}
