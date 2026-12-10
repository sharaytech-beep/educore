import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { createPrismaClient, type PrismaClient } from '@educore/database';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

/**
 * Accès à PostgreSQL. La connexion est ouverte à la première requête :
 * l'API démarre même si la base est momentanément injoignable, et /health le signale.
 * Seuls les repositories des modules utilisent ce service (CLAUDE.md §4).
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: PrismaClient;

  constructor(@Inject(ENV) env: Env) {
    this.client = createPrismaClient({ databaseUrl: env.DATABASE_URL });
  }

  /** Vérifie que la base répond. */
  async ping(): Promise<void> {
    await this.client.$queryRaw`SELECT 1`;
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
