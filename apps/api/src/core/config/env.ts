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

  // ─── Module 01 : authentification ───
  /** Clé AES-256 (32 octets en base64) qui chiffre les secrets MFA en base. Obligatoire, jamais de valeur par défaut. */
  MFA_ENCRYPTION_KEY: z
    .string({ error: 'MFA_ENCRYPTION_KEY est obligatoire (openssl rand -base64 32)' })
    .refine(
      (value) => Buffer.from(value, 'base64').length === 32,
      'MFA_ENCRYPTION_KEY doit faire 32 octets encodés en base64 (openssl rand -base64 32)',
    ),
  /** Durée d'inactivité après laquelle une session expire. */
  SESSION_IDLE_HOURS: z.coerce.number().positive().max(72).default(8),
  /** Durée maximale d'une session, même active. */
  SESSION_ABSOLUTE_DAYS: z.coerce.number().positive().max(30).default(7),
  /**
   * MFA obligatoire pour le Super Admin et les rôles sensibles. `false` est réservé au DÉVELOPPEMENT
   * (essais sans application d'authentification) : refusé en production.
   */
  MFA_ENFORCED: booleanFromString.default(true),
  /** Échecs de connexion tolérés par adresse IP sur 15 minutes avant blocage temporaire de cette IP. */
  LOGIN_IP_MAX_FAILURES: z.coerce.number().int().min(5).default(30),

  // ─── Stockage des fichiers (D-10 : disque, volume en ligne) ───
  /** Dossier des fichiers déposés (logos, signatures…). En ligne : le volume monté sur /app/storage. */
  FILES_STORAGE_DIR: z.string().min(1).default('storage'),
  /** Clé AES-256 (32 octets en base64) qui chiffre les fichiers sensibles (signatures, cachets). Jamais changée. */
  FILES_ENCRYPTION_KEY: z
    .string({ error: 'FILES_ENCRYPTION_KEY est obligatoire (openssl rand -base64 32)' })
    .refine(
      (value) => Buffer.from(value, 'base64').length === 32,
      'FILES_ENCRYPTION_KEY doit faire 32 octets encodés en base64 (openssl rand -base64 32)',
    ),

  // ─── E-mail (Mailpit en développement) ───
  /** Intervalle de distribution des événements métier (ms) ; 0 = pas de distribution automatique (tests). */
  EVENTS_POLL_MS: z.coerce.number().int().min(0).max(60_000).default(2000),
  /** Chromium utilisé pour les PDF (sinon celui installé par Playwright). */
  PDF_CHROMIUM_PATH: z.string().optional(),
  /** Multiplicateur des limites de débit des routes publiques (tests : élevé). */
  RATE_LIMIT_FACTOR: z.coerce.number().int().min(1).max(10_000).default(1),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default('EDUCORE <no-reply@educore.local>'),

  // ─── Paiements mobile money (vides = adaptateur désactivé, aucun paiement simulé) ───
  WAVE_API_KEY: z.string().trim().optional(),
  /** Secret de signature des webhooks Wave (wave_sn_WHS_…), distinct de la clé d'API. */
  WAVE_WEBHOOK_SECRET: z.string().trim().optional(),
  WAVE_API_URL: z.url().default('https://api.wave.com'),
  ORANGE_MONEY_CLIENT_ID: z.string().trim().optional(),
  ORANGE_MONEY_CLIENT_SECRET: z.string().trim().optional(),
  ORANGE_MONEY_MERCHANT_KEY: z.string().trim().optional(),
  /** Vérification des retards et relances automatiques (ms) ; 0 = désactivée (tests). */
  FINANCE_JOBS_MS: z.coerce.number().int().min(0).max(86_400_000).default(3_600_000),

  // ─── SMS et WhatsApp (vides = canal désactivé, aucun envoi simulé) ───
  /** Fournisseur SMS : « orange » (API SMS d'Orange Developer). */
  SMS_PROVIDER: z.string().trim().optional(),
  ORANGE_SMS_CLIENT_ID: z.string().trim().optional(),
  ORANGE_SMS_CLIENT_SECRET: z.string().trim().optional(),
  /** Numéro expéditeur du contrat (ex. +2210000), utilisé dans l'adresse de l'API. */
  ORANGE_SMS_SENDER: z.string().trim().optional(),
  /** Nom d'expéditeur validé par Orange (facultatif). */
  ORANGE_SMS_SENDER_NAME: z.string().trim().optional(),
  ORANGE_SMS_API_URL: z.string().trim().optional(),
  /** WhatsApp Business (API Cloud de Meta) : numéro, jeton et modèle de message approuvé. */
  WHATSAPP_PHONE_NUMBER_ID: z.string().trim().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().trim().optional(),
  WHATSAPP_TEMPLATE_NAME: z.string().trim().optional(),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().trim().optional(),
  WHATSAPP_API_URL: z.string().trim().optional(),
  /** Intervalle de la file d'envoi des notifications (ms) ; 0 = pas d'envoi automatique (tests). */
  NOTIFICATIONS_POLL_MS: z.coerce.number().int().min(0).max(600_000).default(5000),
});

export type Env = z.infer<typeof envSchema>;

/** Règles qui croisent plusieurs variables. */
const crossChecks = envSchema.superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' && !env.MFA_ENFORCED) {
    ctx.addIssue({
      code: 'custom',
      path: ['MFA_ENFORCED'],
      message:
        'MFA_ENFORCED=false est interdit en production (double authentification obligatoire)',
    });
  }
});

export class InvalidEnvironmentError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Configuration invalide :\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'InvalidEnvironmentError';
  }
}

export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = crossChecks.safeParse(source);
  if (!result.success) {
    throw new InvalidEnvironmentError(
      result.error.issues.map(
        (issue) => `${issue.path.join('.') || '(racine)'} : ${issue.message}`,
      ),
    );
  }
  return result.data;
}
