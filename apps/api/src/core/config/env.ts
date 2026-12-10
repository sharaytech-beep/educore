import { z } from 'zod';

const booleanFromString = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

/**
 * Variables d'environnement de l'API, validées au démarrage.
 * Une variable manquante ou invalide arrête le processus avec un message clair (jamais de valeur par défaut silencieuse pour un secret).
 * Les variables des modules suivants (sessions, S3, SMTP…) sont ajoutées ici au fur et à mesure.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z
    .string({ error: 'DATABASE_URL est obligatoire' })
    .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL doit être une adresse postgresql://'),
  REDIS_URL: z
    .string({ error: 'REDIS_URL est obligatoire' })
    .regex(/^rediss?:\/\//, 'REDIS_URL doit être une adresse redis://'),
  /** Derrière l'Ingress Traefik : nécessaire pour avoir la vraie IP du client (limites de tentatives). */
  TRUST_PROXY: booleanFromString.default(false),
  APP_URL: z.url().default('http://localhost:3000'),
});

export type Env = z.infer<typeof envSchema>;

export class InvalidEnvironmentError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Configuration invalide :\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'InvalidEnvironmentError';
  }
}

export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new InvalidEnvironmentError(
      result.error.issues.map(
        (issue) => `${issue.path.join('.') || '(racine)'} : ${issue.message}`,
      ),
    );
  }
  return result.data;
}
