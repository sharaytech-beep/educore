import { PrismaClient } from '@prisma/client';

/**
 * Crée un client Prisma.
 * L'extension qui impose le filtre par établissement (institutionId) et pose le contexte RLS
 * (`set_config('app.current_institution_id', …, true)`) est ajoutée au module 01.
 */
export function createPrismaClient(options: { databaseUrl?: string } = {}): PrismaClient {
  return new PrismaClient({
    datasourceUrl: options.databaseUrl,
    log: [
      { level: 'warn', emit: 'stdout' },
      { level: 'error', emit: 'stdout' },
    ],
  });
}
