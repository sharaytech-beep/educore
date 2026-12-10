import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

/**
 * Connexion Redis (files BullMQ à partir des modules suivants, limitation de débit).
 * Reconnexion automatique : l'API reste démarrée si Redis tombe, et /health le signale.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis;
  private lastErrorLoggedAt = 0;

  constructor(@Inject(ENV) env: Env) {
    this.client = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt) => Math.min(attempt * 500, 5000),
    });
    this.client.on('error', (error) => {
      // Une ligne par minute au plus, pour ne pas noyer les journaux pendant une panne.
      if (Date.now() - this.lastErrorLoggedAt > 60_000) {
        this.lastErrorLoggedAt = Date.now();
        const detail = error.message || (error as NodeJS.ErrnoException).code || error.name;
        this.logger.warn(`Redis injoignable : ${detail}`);
      }
    });
  }

  onModuleInit(): void {
    this.client.connect().catch(() => undefined);
  }

  /** Vérifie que Redis répond. */
  async ping(): Promise<void> {
    if (this.client.status !== 'ready')
      throw new Error(`Redis non connecté (${this.client.status})`);
    await this.client.ping();
  }

  async onModuleDestroy(): Promise<void> {
    this.client.disconnect();
  }
}
