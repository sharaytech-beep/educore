import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';
import type { PaymentDto } from './payments';
import { ENROLLMENT_TYPES, type EnrollmentType } from './students';

/**
 * Module 14 : grilles tarifaires, facturation, avoirs, remises et tiers payeurs (PRD §9.1, 9.2, 9.5, 9.9).
 * Montants en FCFA entiers (nombres JSON entiers ; BigInt en base).
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au maximum.`)
    .transform((v) => (v === '' ? null : v))
    .nullish();

const required = (max: number) =>
  z
    .string({ error: 'Ce champ est obligatoire.' })
    .trim()
    .min(1, 'Ce champ est obligatoire.')
    .max(max, `${max} caractères au maximum.`);

/** Montant en FCFA : entier strictement positif, sans décimales. */
export const fcfaSchema = z.coerce
  .number({ error: 'Montant attendu.' })
  .int('Montant en FCFA entiers, sans décimales.')
  .min(1, 'Le montant doit être positif.')
  .max(10_000_000_000, 'Montant trop élevé.');

const optionalUuid = z
  .union([uuidSchema, z.literal('')])
  .transform((v) => (v === '' ? null : v))
  .nullish();

// ─── Libellés ──────────────────────────────────────────────────────────────────

export const FEE_CATEGORIES = [
  'application',
  'registration',
  'tuition',
  'exam',
  'internship',
  'defense',
  'diploma',
  'other',
] as const;
export type FeeCategory = (typeof FEE_CATEGORIES)[number];
export const FEE_CATEGORY_LABELS: Record<FeeCategory, string> = {
  application: 'Frais de dossier',
  registration: 'Frais d’inscription',
  tuition: 'Frais de scolarité',
  exam: 'Frais d’examen',
  internship: 'Frais de stage',
  defense: 'Frais de soutenance',
  diploma: 'Frais de diplôme',
  other: 'Autres frais',
};

/** Statuts affichés : « en retard » est déduit des échéances dépassées (D-58). */
export const INVOICE_STATUSES = [
  'draft',
  'issued',
  'partially_paid',
  'overdue',
  'paid',
  'cancelled',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Brouillon',
  issued: 'Émise',
  partially_paid: 'Partiellement payée',
  overdue: 'En retard',
  paid: 'Payée',
  cancelled: 'Annulée',
};

export const INVOICE_KINDS = ['invoice', 'credit_note'] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];
export const INVOICE_KIND_LABELS: Record<InvoiceKind, string> = {
  invoice: 'Facture',
  credit_note: 'Avoir',
};

export const INVOICE_SOURCES = ['enrollment', 'manual', 'discount'] as const;
export type InvoiceSource = (typeof INVOICE_SOURCES)[number];
export const INVOICE_SOURCE_LABELS: Record<InvoiceSource, string> = {
  enrollment: 'Inscription',
  manual: 'Saisie manuelle',
  discount: 'Prise en charge',
};

export const DISCOUNT_KINDS = [
  'scholarship',
  'reduction',
  'commercial',
  'exemption',
  'sponsorship',
] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];
export const DISCOUNT_KIND_LABELS: Record<DiscountKind, string> = {
  scholarship: 'Bourse',
  reduction: 'Réduction',
  commercial: 'Remise commerciale',
  exemption: 'Exonération',
  sponsorship: 'Prise en charge (tiers payeur)',
};

export const DISCOUNT_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type DiscountStatus = (typeof DISCOUNT_STATUSES)[number];
export const DISCOUNT_STATUS_LABELS: Record<DiscountStatus, string> = {
  pending: 'En attente de validation',
  approved: 'Appliquée',
  rejected: 'Refusée',
  cancelled: 'Annulée',
};

export const DISCOUNT_MODES = ['percent', 'amount'] as const;
export type DiscountMode = (typeof DISCOUNT_MODES)[number];

export const THIRD_PARTY_KINDS = ['company', 'organization', 'government', 'other'] as const;
export type ThirdPartyKind = (typeof THIRD_PARTY_KINDS)[number];
export const THIRD_PARTY_KIND_LABELS: Record<ThirdPartyKind, string> = {
  company: 'Entreprise',
  organization: 'Organisme',
  government: 'État ou collectivité',
  other: 'Autre',
};

// ─── Réglages ──────────────────────────────────────────────────────────────────

export const financeSettingsSchema = z.object({
  discountApprovalThreshold: z.coerce.number().int().min(0).max(10_000_000_000),
  autoInvoice: z.boolean(),
  autoIssue: z.boolean(),
  studentCategories: z
    .array(z.string().trim().min(1).max(60))
    .max(30)
    .refine(
      (v) => new Set(v.map((c) => c.toLowerCase())).size === v.length,
      'Catégorie en double.',
    ),
  paymentTermDays: z.coerce.number().int().min(0).max(365),
  invoiceFooter: optionalText(500),
  /** Module 15 : relances automatiques aux paliers de retard (jours). */
  remindersEnabled: z.boolean().default(true),
  reminderDays: z
    .array(z.coerce.number().int().min(1, 'Au moins 1 jour.').max(365, '365 jours au maximum.'))
    .max(6, '6 paliers au maximum.')
    .refine((v) => new Set(v).size === v.length, 'Palier en double.')
    .transform((v) => [...v].sort((a, b) => a - b))
    .default([7, 30]),
  receiptFooter: optionalText(500),
});
export type FinanceSettingsInput = z.infer<typeof financeSettingsSchema>;
export type FinanceSettingsDto = Omit<FinanceSettingsInput, 'invoiceFooter' | 'receiptFooter'> & {
  invoiceFooter: string | null;
  receiptFooter: string | null;
};

// ─── Types de frais ────────────────────────────────────────────────────────────

export const feeTypeSchema = z.object({
  name: required(100),
  category: z.enum(FEE_CATEGORIES),
});
export type FeeTypeInput = z.infer<typeof feeTypeSchema>;

export interface FeeTypeDto {
  id: string;
  code: string;
  name: string;
  category: FeeCategory;
  isSystem: boolean;
  archived: boolean;
}

// ─── Grilles tarifaires ────────────────────────────────────────────────────────

export const installmentStepSchema = z.object({
  label: required(60),
  dueDate: isoDateSchema,
  /** Part en points de base : 10 000 = 100 %. */
  share: z.coerce.number().int().min(1).max(10_000),
});

const installmentPlanBase = z.object({
  name: required(60),
  isDefault: z.boolean().default(false),
  steps: z.array(installmentStepSchema).min(1, 'Au moins une échéance.').max(12),
});
export const installmentPlanSchema = installmentPlanBase
  .refine((p) => p.steps.reduce((s, x) => s + x.share, 0) === 10_000, {
    message: 'Les parts des échéances doivent totaliser 100 %.',
    path: ['steps'],
  })
  .refine((p) => p.steps.every((s, i) => i === 0 || s.dueDate >= p.steps[i - 1]!.dueDate), {
    message: 'Les échéances doivent être dans l’ordre chronologique.',
    path: ['steps'],
  });
export type InstallmentPlanInput = z.infer<typeof installmentPlanSchema>;

export const feeItemSchema = z.object({
  feeTypeId: uuidSchema,
  label: required(120),
  amount: fcfaSchema,
  /** Faux : exigé en entier à la première échéance (dossier, inscription). */
  inInstallments: z.boolean().default(true),
});

const feeStructureBase = z.object({
  academicYearId: uuidSchema,
  name: required(120),
  programId: optionalUuid,
  levelId: optionalUuid,
  studentCategory: optionalText(60),
  enrollmentTypes: z.array(z.enum(ENROLLMENT_TYPES)).default([]),
  active: z.boolean().default(true),
  notes: optionalText(1000),
  items: z.array(feeItemSchema).min(1, 'Ajoutez au moins un frais.').max(40),
  plans: z.array(installmentPlanSchema).min(1, 'Ajoutez au moins un plan d’échéances.').max(10),
});
export const feeStructureSchema = feeStructureBase
  .refine((s) => !s.levelId || !!s.programId, {
    message: 'Choisissez la formation du niveau.',
    path: ['levelId'],
  })
  .refine((s) => s.plans.filter((p) => p.isDefault).length <= 1, {
    message: 'Un seul plan par défaut.',
    path: ['plans'],
  });
export type FeeStructureInput = z.infer<typeof feeStructureSchema>;

export const feeStructureListQuerySchema = listQuerySchema.extend({
  academicYearId: uuidSchema.optional(),
  programId: uuidSchema.optional(),
});
export type FeeStructureListQuery = z.infer<typeof feeStructureListQuerySchema>;

export interface InstallmentStepDto {
  label: string;
  dueDate: string;
  share: number;
}
export interface FeeStructureDto {
  id: string;
  academicYearId: string;
  academicYearName: string;
  name: string;
  programId: string | null;
  programName: string | null;
  levelId: string | null;
  levelName: string | null;
  studentCategory: string | null;
  enrollmentTypes: EnrollmentType[];
  active: boolean;
  notes: string | null;
  total: number;
  items: {
    id: string;
    feeTypeId: string;
    feeTypeName: string;
    category: FeeCategory;
    label: string;
    amount: number;
    inInstallments: boolean;
  }[];
  plans: { id: string; name: string; isDefault: boolean; steps: InstallmentStepDto[] }[];
  invoiceCount: number;
}

// ─── Tiers payeurs ─────────────────────────────────────────────────────────────

export const thirdPartySchema = z.object({
  name: required(150),
  kind: z.enum(THIRD_PARTY_KINDS),
  contactName: optionalText(150),
  email: z
    .union([z.email('Adresse e-mail invalide.'), z.literal('')])
    .transform((v) => (v === '' ? null : v))
    .nullish(),
  phone: optionalText(30),
  address: optionalText(300),
  archived: z.boolean().optional(),
});
export type ThirdPartyInput = z.infer<typeof thirdPartySchema>;

export interface ThirdPartyDto {
  id: string;
  name: string;
  kind: ThirdPartyKind;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  archived: boolean;
}

// ─── Factures ──────────────────────────────────────────────────────────────────

export const invoiceLineSchema = z.object({
  feeTypeId: optionalUuid,
  label: required(160),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  unitAmount: fcfaSchema,
  inInstallments: z.boolean().default(true),
});

export const invoiceInstallmentSchema = z.object({
  label: optionalText(60),
  dueDate: isoDateSchema,
  amount: fcfaSchema,
});

export const invoiceSchema = z.object({
  studentId: uuidSchema,
  enrollmentId: optionalUuid,
  academicYearId: optionalUuid,
  thirdPartyId: optionalUuid,
  label: optionalText(160),
  notes: optionalText(1000),
  lines: z.array(invoiceLineSchema).min(1, 'Ajoutez au moins une ligne.').max(50),
  /** Échéancier libre ; absent : une seule échéance au délai de paiement des réglages. */
  installments: z.array(invoiceInstallmentSchema).max(12).optional(),
  issue: z.boolean().default(false),
});
export type InvoiceInput = z.infer<typeof invoiceSchema>;
export const updateInvoiceSchema = invoiceSchema.omit({ studentId: true, issue: true });
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;

export const invoiceFromStructureSchema = z.object({
  enrollmentId: uuidSchema,
  structureId: optionalUuid,
  planId: optionalUuid,
  issue: z.boolean().default(true),
});
export type InvoiceFromStructureInput = z.infer<typeof invoiceFromStructureSchema>;

export const invoiceListQuerySchema = listQuerySchema.extend({
  status: z.enum(INVOICE_STATUSES).optional(),
  kind: z.enum(INVOICE_KINDS).optional(),
  studentId: uuidSchema.optional(),
  academicYearId: uuidSchema.optional(),
  thirdPartyId: uuidSchema.optional(),
});
export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;

export const creditNoteSchema = z.object({
  amount: fcfaSchema,
  reason: required(1000),
});
export type CreditNoteInput = z.infer<typeof creditNoteSchema>;

export const cancelInvoiceSchema = z.object({ reason: required(1000) });
export type CancelInvoiceInput = z.infer<typeof cancelInvoiceSchema>;

export interface InvoiceInstallmentDto {
  id: string;
  rank: number;
  label: string;
  dueDate: string;
  /** Montant initial de l'échéance. */
  amount: number;
  /** Part effacée par les avoirs (imputés sur les dernières échéances). */
  credited: number;
  /** Part réglée (paiements imputés sur les premières échéances). */
  paid: number;
  remaining: number;
  overdue: boolean;
}

export interface InvoiceDto {
  id: string;
  kind: InvoiceKind;
  number: string | null;
  status: InvoiceStatus;
  source: InvoiceSource;
  studentId: string;
  studentName: string;
  matricule: string;
  academicYearName: string | null;
  thirdPartyId: string | null;
  thirdPartyName: string | null;
  label: string | null;
  issueDate: string | null;
  total: number;
  paidAmount: number;
  creditedAmount: number;
  balance: number;
  nextDueDate: string | null;
  creditedInvoiceNumber: string | null;
  createdAt: string;
}

export interface InvoiceDetail extends InvoiceDto {
  enrollmentId: string | null;
  academicYearId: string | null;
  structureId: string | null;
  structureName: string | null;
  planName: string | null;
  notes: string | null;
  reason: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  issuedAt: string | null;
  issuedBy: string | null;
  createdBy: string | null;
  lines: {
    id: string;
    kind: 'fee' | 'discount' | 'credit';
    feeTypeId: string | null;
    feeTypeName: string | null;
    label: string;
    quantity: number;
    unitAmount: number;
    amount: number;
    inInstallments: boolean;
  }[];
  installments: InvoiceInstallmentDto[];
  creditNotes: {
    id: string;
    number: string | null;
    total: number;
    reason: string | null;
    issueDate: string | null;
  }[];
  discounts: DiscountDto[];
  /** Module 15 : paiements affectés (part nette de chaque paiement). */
  payments: {
    paymentId: string;
    reference: string;
    paidOn: string;
    methodLabel: string;
    amount: number;
  }[];
  can: {
    edit: boolean;
    issue: boolean;
    cancel: boolean;
    creditNote: boolean;
    discount: boolean;
    /** Enregistrer un paiement au guichet. */
    pay: boolean;
    /** Payer en ligne (étudiant, tuteur ; adaptateur actif). */
    payOnline: boolean;
    /** Déclarer un paiement Mobile Money avec sa capture d'écran (étudiant, tuteur ; D-91). */
    declarePayment: boolean;
  };
}

// ─── Remises ───────────────────────────────────────────────────────────────────

/** Envoyée en multipart (justificatif joint) : les champs arrivent en texte. */
const discountBase = z.object({
  invoiceId: uuidSchema,
  kind: z.enum(DISCOUNT_KINDS),
  mode: z.enum(DISCOUNT_MODES),
  /** Pourcentage (0,01 à 100). */
  rate: z.coerce.number().min(0.01).max(100).nullish(),
  amount: fcfaSchema.nullish(),
  feeTypeId: optionalUuid,
  thirdPartyId: optionalUuid,
  label: optionalText(160),
  justification: required(2000),
});
export const discountSchema = discountBase
  .refine((d) => (d.mode === 'percent' ? d.rate != null : d.amount != null), {
    message: 'Indiquez le pourcentage ou le montant.',
    path: ['amount'],
  })
  .refine((d) => (d.kind === 'sponsorship') === !!d.thirdPartyId, {
    message: 'Une prise en charge désigne son tiers payeur (et elle seule).',
    path: ['thirdPartyId'],
  });
export type DiscountInput = z.infer<typeof discountSchema>;

export const discountDecisionSchema = z.object({ note: optionalText(1000) });
export type DiscountDecisionInput = z.infer<typeof discountDecisionSchema>;
export const discountRejectSchema = z.object({ note: required(1000) });
export type DiscountRejectInput = z.infer<typeof discountRejectSchema>;

export const discountListQuerySchema = listQuerySchema.extend({
  status: z.enum(DISCOUNT_STATUSES).optional(),
  kind: z.enum(DISCOUNT_KINDS).optional(),
  studentId: uuidSchema.optional(),
});
export type DiscountListQuery = z.infer<typeof discountListQuerySchema>;

export interface DiscountDto {
  id: string;
  kind: DiscountKind;
  status: DiscountStatus;
  studentId: string;
  studentName: string;
  invoiceId: string;
  invoiceNumber: string | null;
  feeTypeName: string | null;
  mode: DiscountMode;
  /** Pourcentage (mode percent). */
  rate: number | null;
  amount: number;
  thirdPartyName: string | null;
  label: string;
  justification: string;
  hasFile: boolean;
  requestedBy: string | null;
  requestedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  /** Au-delà du seuil : validation par un second responsable. */
  needsApproval: boolean;
  can: { approve: boolean; cancel: boolean };
}

// ─── Fiche étudiant ────────────────────────────────────────────────────────────

export interface StudentFinanceDto {
  invoiced: number;
  credited: number;
  paid: number;
  balance: number;
  overdue: number;
  /** Module 15 : trop-perçu disponible (paiements non affectés ni remboursés). */
  credit: number;
  invoices: InvoiceDto[];
  payments: PaymentDto[];
  installments: (InvoiceInstallmentDto & { invoiceId: string; invoiceNumber: string | null })[];
  discounts: DiscountDto[];
}
