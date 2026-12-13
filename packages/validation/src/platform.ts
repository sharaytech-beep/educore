import { z } from 'zod';
import { emailSchema } from './auth';
import { isoDateSchema } from './institution';
import { listQuerySchema } from './pagination';

/** Module 19 : console du Super Admin (établissements, registre des modules, offres, abonnements). */

const moduleCodesSchema = z.array(z.string().trim().min(1).max(60)).max(60);
/** Limite d'une offre : entier positif, ou null pour « illimité ». */
const limitSchema = z.coerce.number().int().positive('La limite doit être positive.').nullable();
/** Prix en FCFA entiers (pas de centimes), null tant qu'il n'est pas fixé. */
const priceSchema = z.coerce.number().int('Montant en FCFA, sans décimales.').min(0).nullable();

export const createPlatformInstitutionSchema = z.object({
  name: z.string().trim().min(2, 'Le nom est obligatoire.').max(150),
  directorEmail: emailSchema,
  planId: z.uuid({ error: 'Offre invalide.' }).nullish(),
});
export type CreatePlatformInstitutionInput = z.infer<typeof createPlatformInstitutionSchema>;

export const updatePlatformInstitutionSchema = z.object({
  name: z.string().trim().min(2, 'Le nom est obligatoire.').max(150),
});
export type UpdatePlatformInstitutionInput = z.infer<typeof updatePlatformInstitutionSchema>;

export const suspendInstitutionSchema = z.object({
  reason: z.string().trim().min(5, 'Indiquez le motif (5 caractères au moins).').max(500),
});
export type SuspendInstitutionInput = z.infer<typeof suspendInstitutionSchema>;

export const inviteDirectorSchema = z.object({ email: emailSchema });
export type InviteDirectorInput = z.infer<typeof inviteDirectorSchema>;

export const setModuleStatusSchema = z.object({ status: z.enum(['available', 'maintenance']) });
export type SetModuleStatusInput = z.infer<typeof setModuleStatusSchema>;

export const planInputSchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,30}$/, 'Code : lettres minuscules, chiffres et tirets.'),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(500).nullish(),
  monthlyPrice: priceSchema,
  yearlyPrice: priceSchema,
  maxStudents: limitSchema,
  maxCampuses: limitSchema,
  maxUsers: limitSchema,
  maxStorageMb: limitSchema,
  modules: moduleCodesSchema,
  isActive: z.boolean().default(true),
});
export type PlanInput = z.infer<typeof planInputSchema>;

export const SUBSCRIPTION_STATUSES = ['trial', 'active', 'expired', 'cancelled'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  trial: 'Essai',
  active: 'Actif',
  expired: 'Expiré',
  cancelled: 'Résilié',
};

export const createSubscriptionSchema = z
  .object({
    planId: z.uuid({ error: 'Choisissez une offre.' }),
    status: z.enum(['trial', 'active']).default('active'),
    startsOn: isoDateSchema,
    endsOn: isoDateSchema.nullish(),
    extraModules: moduleCodesSchema.default([]),
    notes: z.string().trim().max(1000).nullish(),
  })
  .refine((v) => !v.endsOn || v.endsOn >= v.startsOn, {
    path: ['endsOn'],
    message: 'La fin doit suivre le début.',
  });
export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;

export const updateSubscriptionSchema = z.object({
  status: z.enum(SUBSCRIPTION_STATUSES).optional(),
  endsOn: isoDateSchema.nullish(),
  extraModules: moduleCodesSchema.optional(),
  notes: z.string().trim().max(1000).nullish(),
});
export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;

export const SUBSCRIPTION_PAYMENT_METHODS = [
  'transfer',
  'wave',
  'orange_money',
  'cash',
  'check',
] as const;
export const SUBSCRIPTION_PAYMENT_METHOD_LABELS: Record<
  (typeof SUBSCRIPTION_PAYMENT_METHODS)[number],
  string
> = {
  transfer: 'Virement',
  wave: 'Wave',
  orange_money: 'Orange Money',
  cash: 'Espèces',
  check: 'Chèque',
};

export const createSubscriptionPaymentSchema = z
  .object({
    amount: z.coerce.number().int('Montant en FCFA, sans décimales.').positive('Montant positif.'),
    paidOn: isoDateSchema,
    method: z.enum(SUBSCRIPTION_PAYMENT_METHODS),
    externalRef: z.string().trim().max(120).nullish(),
    periodStart: isoDateSchema.nullish(),
    periodEnd: isoDateSchema.nullish(),
  })
  .refine((v) => !v.periodStart || !v.periodEnd || v.periodEnd >= v.periodStart, {
    path: ['periodEnd'],
    message: 'La fin de période doit suivre son début.',
  });
export type CreateSubscriptionPaymentInput = z.infer<typeof createSubscriptionPaymentSchema>;

export const cancelSubscriptionPaymentSchema = z.object({
  reason: z.string().trim().min(5, 'Indiquez le motif (5 caractères au moins).').max(500),
});
export type CancelSubscriptionPaymentInput = z.infer<typeof cancelSubscriptionPaymentSchema>;

export const platformInstitutionListQuerySchema = listQuerySchema.extend({
  status: z.enum(['active', 'suspended']).optional(),
});
export type PlatformInstitutionListQuery = z.infer<typeof platformInstitutionListQuerySchema>;

export const securityLogQuerySchema = listQuerySchema;
export type SecurityLogQuery = z.infer<typeof securityLogQuerySchema>;

// ─── Réponses ──────────────────────────────────────────────────────────────────────────────────

export interface UsageDto {
  students: number;
  users: number;
  campuses: number;
  storageMb: number;
}

export interface PlanDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthlyPrice: number | null;
  yearlyPrice: number | null;
  maxStudents: number | null;
  maxCampuses: number | null;
  maxUsers: number | null;
  maxStorageMb: number | null;
  modules: string[];
  isActive: boolean;
  /** Abonnements en cours sur cette offre. */
  subscriptions: number;
}

export interface SubscriptionPaymentDto {
  id: string;
  reference: string;
  amount: number;
  paidOn: string;
  method: string;
  externalRef: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface SubscriptionDto {
  id: string;
  plan: { id: string; code: string; name: string };
  status: SubscriptionStatus;
  startsOn: string;
  endsOn: string | null;
  extraModules: string[];
  notes: string | null;
  paidTotal: number;
  payments: SubscriptionPaymentDto[];
}

export interface PlatformInstitutionRow {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  createdAt: string;
  usage: UsageDto;
  subscription: { planName: string; status: SubscriptionStatus; endsOn: string | null } | null;
}

export interface PlatformModuleDto {
  code: string;
  name: string;
  description: string;
  version: string;
  dependencies: string[];
  status: 'available' | 'maintenance';
}

export interface PlatformInstitutionModuleDto extends PlatformModuleDto {
  enabled: boolean;
  /** Inclus dans l'offre en cours (ou à la carte) ; null sans abonnement en cours. */
  inPlan: boolean | null;
}

export interface PlatformInstitutionDetail extends PlatformInstitutionRow {
  limits: {
    maxStudents: number | null;
    maxCampuses: number | null;
    maxUsers: number | null;
    maxStorageMb: number | null;
  } | null;
  directors: Array<{ email: string; name: string; status: string }>;
  modules: PlatformInstitutionModuleDto[];
  subscriptions: SubscriptionDto[];
}

export interface PlatformStatsDto {
  institutions: { total: number; active: number; suspended: number };
  usage: UsageDto;
  subscriptions: Array<{ planName: string; count: number }>;
  withoutSubscription: number;
  paymentsThisYear: number;
  modulesInMaintenance: number;
  health: { database: 'ok' | 'error' };
  /** Étudiants par établissement (volumes seulement), du plus grand au plus petit, 8 au plus. */
  studentsByInstitution: Array<{ id: string; name: string; students: number }>;
  /** Établissements clients en fin de mois, sur les 12 derniers mois (`period` = AAAA-MM). */
  growth: Array<{ period: string; institutions: number }>;
  /** Paiements d'abonnement encaissés (hors annulés) par mois, sur les 12 derniers mois. */
  revenue: Array<{ period: string; amount: number }>;
  /** Derniers événements du journal de sécurité. */
  recentSecurity: SecurityLogRow[];
}

export interface SecurityLogRow {
  id: string;
  at: string;
  action: string;
  actor: string | null;
  institution: string | null;
  ip: string | null;
}
