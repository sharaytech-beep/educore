import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import {
  createPrismaClient,
  runInTenantTransaction,
  withTenantIsolation,
  type PrismaClient,
  type TenantPrismaClient,
  type TenantTransactionClient,
} from '@educore/database';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

/**
 * Accès à PostgreSQL avec le compte applicatif (educore_app), toujours soumis à la RLS.
 * La connexion est ouverte à la première requête : l'API démarre même si la base est injoignable, et /health le signale.
 * Seuls les repositories utilisent ce service (CLAUDE.md §4).
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  private readonly base: PrismaClient;
  /** Client isolé par établissement : filtre institutionId automatique, refus sans contexte, variable RLS posée. */
  readonly db: TenantPrismaClient;

  constructor(@Inject(ENV) env: Env) {
    this.base = createPrismaClient({ databaseUrl: env.DATABASE_URL });
    this.db = withTenantIsolation(this.base);
  }

  /** Transaction interactive dans l'établissement courant (opérations en plusieurs étapes). */
  tx<T>(
    fn: (tx: TenantTransactionClient) => Promise<T>,
    options?: { maxWait?: number; timeout?: number },
  ): Promise<T> {
    return runInTenantTransaction(this.db, fn, options);
  }

  /** Vérifie que la base répond. */
  async ping(): Promise<void> {
    await this.base.$queryRaw`SELECT 1`;
  }

  async onModuleDestroy(): Promise<void> {
    await this.base.$disconnect();
  }
}
