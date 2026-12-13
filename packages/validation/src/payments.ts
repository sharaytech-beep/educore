import { z } from 'zod';
import { fcfaSchema } from './finance';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

/**
 * Module 15 : paiements, affectations, trop-perçus, remboursements, caisse, impayés, paiement en ligne et tableaux
 * financiers (PRD §9.3, 9.4, 9.6 à 9.9). Montants en FCFA entiers (BigInt en base).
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

/** Montant en FCFA, zéro accepté (fond de caisse, comptage). */
export const fcfaOrZeroSchema = z.coerce
  .number({ error: 'Montant attendu.' })
  .int('Montant en FCFA entiers, sans décimales.')
  .min(0, 'Le montant ne peut pas être négatif.')
  .max(10_000_000_000, 'Montant trop élevé.');

// ─── Modes de paiement ─────────────────────────────────────────────────────────

export const PAYMENT_METHOD_KINDS = [
  'cash',
  'bank_transfer',
  'check',
  'wave',
  'orange_money',
  'free_money',
  'other',
] as const;
export type PaymentMethodKind = (typeof PAYMENT_METHOD_KINDS)[number];
export const PAYMENT_METHOD_KIND_LABELS: Record<PaymentMethodKind, string> = {
  cash: 'Espèces',
  bank_transfer: 'Virement bancaire',
  check: 'Chèque',
  wave: 'Wave',
  orange_money: 'Orange Money',
  free_money: 'Free Money',
  other: 'Autre',
};

export const paymentMethodSchema = z.object({
  label: required(80),
  requiresReference: z.boolean().default(false),
  active: z.boolean().default(true),
  /** Consignes montrées à l'étudiant (numéro marchand, nom du compte…), D-91. */
  instructions: optionalText(500),
});
export type PaymentMethodInput = z.infer<typeof paymentMethodSchema>;

export interface PaymentMethodDto {
  id: string;
  kind: PaymentMethodKind;
  label: string;
  requiresReference: boolean;
  isSystem: boolean;
  active: boolean;
  instructions: string | null;
  /** Mode en ligne : adaptateur de l'opérateur configuré (clés d'API présentes). */
  online: { available: boolean; reason: string | null } | null;
}

// ─── Paiements ─────────────────────────────────────────────────────────────────

export const PAYMENT_STATUSES = ['valid', 'cancelled'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  valid: 'Enregistré',
  cancelled: 'Annulé',
};
export const PAYMENT_CHANNELS = ['counter', 'online', 'declared'] as const;
export type PaymentChannel = (typeof PAYMENT_CHANNELS)[number];
export const PAYMENT_CHANNEL_LABELS: Record<PaymentChannel, string> = {
  counter: 'Guichet',
  online: 'En ligne',
  declared: 'Mobile Money déclaré',
};

export const allocationSchema = z.object({
  invoiceId: uuidSchema,
  amount: fcfaSchema,
});
export type AllocationInput = z.infer<typeof allocationSchema>;

const paymentBase = z.object({
  studentId: uuidSchema,
  methodId: uuidSchema,
  amount: fcfaSchema,
  paidOn: isoDateSchema,
  externalReference: optionalText(120),
  payerName: optionalText(160),
  notes: optionalText(1000),
  /**
   * Affectations choisies. Absentes : le paiement règle d'abord les échéances les plus anciennes des factures
   * ouvertes de l'étudiant (hors factures adressées à un tiers payeur). Le reste devient un trop-perçu.
   */
  allocations: z.array(allocationSchema).max(50).optional(),
});
export const paymentSchema = paymentBase.refine(
  (p) =>
    !p.allocations || new Set(p.allocations.map((a) => a.invoiceId)).size === p.allocations.length,
  { message: 'Une facture ne figure qu’une fois.', path: ['allocations'] },
);
export type PaymentInput = z.infer<typeof paymentSchema>;

export const cancelPaymentSchema = z.object({ reason: required(1000) });
export type CancelPaymentInput = z.infer<typeof cancelPaymentSchema>;

export const allocateCreditSchema = z.object({
  invoiceId: uuidSchema,
  amount: fcfaSchema,
});
export type AllocateCreditInput = z.infer<typeof allocateCreditSchema>;

export const paymentListQuerySchema = listQuerySchema.extend({
  status: z.enum(PAYMENT_STATUSES).optional(),
  channel: z.enum(PAYMENT_CHANNELS).optional(),
  methodId: uuidSchema.optional(),
  studentId: uuidSchema.optional(),
  invoiceId: uuidSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  /** Paiements avec un trop-perçu disponible. */
  withCredit: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;

export interface PaymentDto {
  id: string;
  reference: string;
  status: PaymentStatus;
  channel: PaymentChannel;
  studentId: string;
  studentName: string;
  matricule: string;
  methodId: string;
  methodLabel: string;
  methodKind: PaymentMethodKind;
  amount: number;
  allocatedAmount: number;
  refundedAmount: number;
  /** Trop-perçu disponible : ni affecté ni remboursé. */
  credit: number;
  paidOn: string;
  externalReference: string | null;
  payerName: string | null;
  receivedBy: string | null;
  createdAt: string;
  hasReceipt: boolean;
}

export interface PaymentDetail extends PaymentDto {
  notes: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cashSessionId: string | null;
  cashRegisterName: string | null;
  receiptNumber: string | null;
  receiptVerificationUrl: string | null;
  allocations: {
    id: string;
    invoiceId: string;
    invoiceNumber: string | null;
    amount: number;
    reason: string | null;
    createdAt: string;
  }[];
  refunds: RefundDto[];
  can: { cancel: boolean; allocate: boolean; refund: boolean };
}

// ─── Remboursements ────────────────────────────────────────────────────────────

export const REFUND_STATUSES = ['pending', 'approved', 'paid', 'rejected', 'cancelled'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];
export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  pending: 'En attente',
  approved: 'Validé',
  paid: 'Versé',
  rejected: 'Refusé',
  cancelled: 'Annulé',
};

export const refundSchema = z.object({
  paymentId: uuidSchema,
  amount: fcfaSchema,
  reason: required(1000),
});
export type RefundInput = z.infer<typeof refundSchema>;

export const refundDecisionSchema = z.object({ note: optionalText(1000) });
export type RefundDecisionInput = z.infer<typeof refundDecisionSchema>;
export const refundRejectSchema = z.object({ note: required(1000) });
export type RefundRejectInput = z.infer<typeof refundRejectSchema>;
export const refundPaySchema = z.object({
  methodId: uuidSchema,
  payoutReference: optionalText(120),
});
export type RefundPayInput = z.infer<typeof refundPaySchema>;

export const refundListQuerySchema = listQuerySchema.extend({
  status: z.enum(REFUND_STATUSES).optional(),
  studentId: uuidSchema.optional(),
});
export type RefundListQuery = z.infer<typeof refundListQuerySchema>;

export interface RefundDto {
  id: string;
  status: RefundStatus;
  studentId: string;
  studentName: string;
  paymentId: string;
  paymentReference: string;
  amount: number;
  reason: string;
  requestedBy: string | null;
  requestedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  methodLabel: string | null;
  payoutReference: string | null;
  paidAt: string | null;
  paidBy: string | null;
  can: { approve: boolean; pay: boolean; cancel: boolean };
}

// ─── Caisse ────────────────────────────────────────────────────────────────────

export const cashRegisterSchema = z.object({
  name: required(80),
  campusId: z
    .union([uuidSchema, z.literal('')])
    .transform((v) => (v === '' ? null : v))
    .nullish(),
  archived: z.boolean().default(false),
});
export type CashRegisterInput = z.infer<typeof cashRegisterSchema>;

export interface CashRegisterDto {
  id: string;
  name: string;
  campusId: string | null;
  campusName: string | null;
  archived: boolean;
  openSession: { id: string; openedBy: string | null; openedAt: string } | null;
}

export const openCashSessionSchema = z.object({
  registerId: uuidSchema,
  openingFloat: fcfaOrZeroSchema,
});
export type OpenCashSessionInput = z.infer<typeof openCashSessionSchema>;

export const cashExpenseSchema = z.object({
  amount: fcfaSchema,
  label: required(200),
  category: optionalText(80),
});
export type CashExpenseInput = z.infer<typeof cashExpenseSchema>;

export const closeCashSessionSchema = z.object({
  countedAmount: fcfaOrZeroSchema,
  note: optionalText(1000),
});
export type CloseCashSessionInput = z.infer<typeof closeCashSessionSchema>;

export const cashSessionListQuerySchema = listQuerySchema.extend({
  registerId: uuidSchema.optional(),
  status: z.enum(['open', 'closed']).optional(),
});
export type CashSessionListQuery = z.infer<typeof cashSessionListQuerySchema>;

export const CASH_TRANSACTION_KINDS = ['receipt', 'expense', 'refund', 'reversal'] as const;
export type CashTransactionKind = (typeof CASH_TRANSACTION_KINDS)[number];
export const CASH_TRANSACTION_KIND_LABELS: Record<CashTransactionKind, string> = {
  receipt: 'Recette',
  expense: 'Dépense',
  refund: 'Remboursement',
  reversal: 'Annulation de recette',
};

export interface CashSessionDto {
  id: string;
  registerId: string;
  registerName: string;
  status: 'open' | 'closed';
  openingFloat: number;
  openedAt: string;
  openedBy: string | null;
  receipts: number;
  expenses: number;
  /** Fond + entrées − sorties, à l'instant (ou à la clôture). */
  expectedAmount: number;
  countedAmount: number | null;
  difference: number | null;
  closingNote: string | null;
  closedAt: string | null;
  closedBy: string | null;
}

export interface CashSessionDetail extends CashSessionDto {
  transactions: {
    id: string;
    kind: CashTransactionKind;
    reference: string;
    amount: number;
    label: string;
    category: string | null;
    paymentId: string | null;
    createdAt: string;
    createdBy: string | null;
  }[];
  can: { operate: boolean; close: boolean };
}

// ─── Impayés et relances ───────────────────────────────────────────────────────

export const debtorListQuerySchema = listQuerySchema.extend({
  /** Seulement les débiteurs avec une échéance dépassée. */
  overdueOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  minDaysLate: z.coerce.number().int().min(0).max(3650).optional(),
  programId: uuidSchema.optional(),
  academicYearId: uuidSchema.optional(),
});
export type DebtorListQuery = z.infer<typeof debtorListQuerySchema>;

export interface DebtorDto {
  /** Identifiant de ligne : celui de l'étudiant. */
  id: string;
  studentId: string;
  studentName: string;
  matricule: string;
  programName: string | null;
  invoices: number;
  balance: number;
  overdueAmount: number;
  oldestDueDate: string | null;
  daysLate: number;
  lastReminderAt: string | null;
  reminders: number;
}

export const reminderSchema = z.object({
  studentIds: z.array(uuidSchema).min(1, 'Choisissez au moins un étudiant.').max(200),
  message: optionalText(1000),
});
export type ReminderInput = z.infer<typeof reminderSchema>;

export const reminderListQuerySchema = listQuerySchema.extend({
  studentId: uuidSchema.optional(),
  kind: z.enum(['manual', 'automatic']).optional(),
});
export type ReminderListQuery = z.infer<typeof reminderListQuerySchema>;

export const REMINDER_KIND_LABELS: Record<'manual' | 'automatic', string> = {
  manual: 'Manuelle',
  automatic: 'Automatique',
};

export interface ReminderDto {
  id: string;
  kind: 'manual' | 'automatic';
  stage: number | null;
  studentId: string;
  studentName: string;
  invoiceNumber: string | null;
  amountDue: number;
  channels: string[];
  recipients: number;
  message: string;
  sentAt: string;
  sentBy: string | null;
}

// ─── Paiement en ligne ─────────────────────────────────────────────────────────

export const PAYMENT_PROVIDERS = ['wave', 'orange_money'] as const;
export type PaymentProviderKey = (typeof PAYMENT_PROVIDERS)[number];
export const PAYMENT_PROVIDER_LABELS: Record<PaymentProviderKey, string> = {
  wave: 'Wave',
  orange_money: 'Orange Money',
};

export interface PaymentProviderStatusDto {
  provider: PaymentProviderKey;
  label: string;
  available: boolean;
  /** Raison de l'indisponibilité (clés absentes, spécification à obtenir). */
  reason: string | null;
}

export const payOnlineSchema = z.object({
  provider: z.enum(PAYMENT_PROVIDERS),
  /** Montant à régler ; par défaut le reste dû. */
  amount: fcfaSchema.optional(),
});
export type PayOnlineInput = z.infer<typeof payOnlineSchema>;

export const PAYMENT_INTENT_STATUS_LABELS: Record<
  'pending' | 'succeeded' | 'failed' | 'expired',
  string
> = {
  pending: 'En attente de confirmation',
  succeeded: 'Paiement confirmé',
  failed: 'Paiement échoué',
  expired: 'Session expirée',
};

export interface PaymentIntentDto {
  id: string;
  provider: PaymentProviderKey;
  invoiceId: string;
  invoiceNumber: string | null;
  amount: number;
  status: 'pending' | 'succeeded' | 'failed' | 'expired';
  checkoutUrl: string | null;
  failureReason: string | null;
  paymentId: string | null;
  paymentReference: string | null;
  createdAt: string;
}

// ─── Paiements Mobile Money déclarés (D-91) ────────────────────────────────────

/** Modes que l'étudiant peut déclarer avec une capture d'écran (transfert Mobile Money). */
export const DECLARABLE_METHOD_KINDS = ['wave', 'orange_money', 'free_money'] as const;

/** Champs du formulaire (multipart, avec la capture d'écran dans `file`). */
export const paymentDeclarationSchema = z.object({
  methodId: uuidSchema,
  amount: fcfaSchema,
  paidOn: isoDateSchema,
  transactionReference: required(80),
  payerPhone: optionalText(30),
  note: optionalText(500),
});
export type PaymentDeclarationInput = z.infer<typeof paymentDeclarationSchema>;

export const PAYMENT_DECLARATION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type PaymentDeclarationStatus = (typeof PAYMENT_DECLARATION_STATUSES)[number];
export const PAYMENT_DECLARATION_STATUS_LABELS: Record<PaymentDeclarationStatus, string> = {
  pending: 'À vérifier',
  approved: 'Validé',
  rejected: 'Refusé',
};

export const paymentDeclarationListQuerySchema = listQuerySchema.extend({
  status: z.enum(PAYMENT_DECLARATION_STATUSES).optional(),
  invoiceId: uuidSchema.optional(),
  studentId: uuidSchema.optional(),
});
export type PaymentDeclarationListQuery = z.infer<typeof paymentDeclarationListQuerySchema>;

/** Validation : le montant peut être corrigé d'après la capture (montant réellement reçu). */
export const approveDeclarationSchema = z.object({ amount: fcfaSchema.optional() });
export type ApproveDeclarationInput = z.infer<typeof approveDeclarationSchema>;

export const rejectDeclarationSchema = z.object({ reason: required(500) });
export type RejectDeclarationInput = z.infer<typeof rejectDeclarationSchema>;

export interface DeclarableMethodDto {
  id: string;
  kind: PaymentMethodKind;
  label: string;
  instructions: string | null;
}

export interface PaymentDeclarationDto {
  id: string;
  student: { id: string; name: string; matricule: string | null };
  invoice: { id: string; number: string | null; balance: number };
  method: { id: string; label: string; kind: PaymentMethodKind };
  amount: number;
  paidOn: string;
  transactionReference: string;
  payerPhone: string | null;
  note: string | null;
  proofMimeType: string;
  status: PaymentDeclarationStatus;
  rejectReason: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  payment: { id: string; reference: string } | null;
  createdAt: string;
  createdBy: string | null;
  can: { review: boolean };
}

// ─── Tableaux financiers ───────────────────────────────────────────────────────

export const financeReportQuerySchema = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  academicYearId: uuidSchema.optional(),
  granularity: z.enum(['day', 'month', 'year']).default('day'),
});
export type FinanceReportQuery = z.infer<typeof financeReportQuerySchema>;

export interface FinanceReportDto {
  from: string;
  to: string;
  granularity: 'day' | 'month' | 'year';
  /** Factures émises (hors annulées) sur la période ou l'année choisie. */
  invoiced: number;
  credited: number;
  /** Encaissé : paiements valides reçus sur la période, moins les remboursements versés. */
  collected: number;
  refunded: number;
  /** Reste dû à ce jour sur les factures retenues. */
  outstanding: number;
  overdue: number;
  /** Taux de recouvrement des factures retenues : réglé / (facturé − avoirs), en %. */
  recoveryRate: number | null;
  series: { period: string; amount: number; count: number }[];
  byMethod: { methodLabel: string; amount: number; count: number }[];
  byProgram: {
    programId: string | null;
    programName: string;
    invoiced: number;
    paid: number;
    outstanding: number;
  }[];
}
