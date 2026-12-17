import { z } from 'zod';
import { uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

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

// ─── Documents délivrés aux étudiants (module 08) ──────────────────────────────

/** Modèles de documents délivrés à un étudiant : demandables et générables depuis la fiche. */
export const STUDENT_DOCUMENT_KEYS = [
  'students.school_certificate',
  'students.enrollment_certificate',
  'students.card',
] as const;
export type StudentDocumentKey = (typeof STUDENT_DOCUMENT_KEYS)[number];
export const STUDENT_DOCUMENT_LABELS: Record<StudentDocumentKey, string> = {
  'students.school_certificate': 'Certificat de scolarité',
  'students.enrollment_certificate': 'Attestation d’inscription',
  'students.card': 'Carte d’étudiant',
};

/**
 * Documents qu'un étudiant (ou la scolarité pour lui) peut demander. Le relevé et l'attestation de réussite sont
 * émis depuis les délibérations (module 13) : la demande est délivrée en y joignant un document déjà émis.
 */
export const LINKED_REQUEST_KEYS = [
  'deliberations.transcript',
  'deliberations.attestation',
] as const;
export type LinkedRequestKey = (typeof LINKED_REQUEST_KEYS)[number];
export const REQUESTABLE_DOCUMENT_KEYS = [
  ...STUDENT_DOCUMENT_KEYS,
  ...LINKED_REQUEST_KEYS,
] as const;
export type RequestableDocumentKey = (typeof REQUESTABLE_DOCUMENT_KEYS)[number];
export const REQUESTABLE_DOCUMENT_LABELS: Record<RequestableDocumentKey, string> = {
  ...STUDENT_DOCUMENT_LABELS,
  'deliberations.transcript': 'Relevé de notes',
  'deliberations.attestation': 'Attestation de réussite',
};
export function isLinkedRequestKey(key: string): key is LinkedRequestKey {
  return (LINKED_REQUEST_KEYS as readonly string[]).includes(key);
}
/** Documents émis qui peuvent délivrer une demande liée (préfixe du modèle). */
export function matchesLinkedRequest(key: LinkedRequestKey, templateKey: string): boolean {
  return key === 'deliberations.transcript'
    ? templateKey.startsWith('deliberations.transcript')
    : templateKey === 'deliberations.attestation';
}

// ─── Modèles personnalisables ──────────────────────────────────────────────────

export interface DocumentTemplateVariable {
  name: string;
  label: string;
}

export interface DocumentTemplateSummary {
  key: string;
  label: string;
  format: 'A4' | 'A4L' | 'A6';
  /** Vrai si l'établissement a remplacé le modèle par défaut. */
  customized: boolean;
  version: number | null;
  updatedAt: string | null;
}

export interface DocumentTemplateDetail extends DocumentTemplateSummary {
  defaultTitle: string;
  defaultBody: string;
  title: string;
  body: string;
  css: string | null;
  variables: DocumentTemplateVariable[];
}

export const documentTemplateInputSchema = z.object({
  title: required(200),
  body: required(50_000),
  css: optionalText(20_000),
});
export type DocumentTemplateInput = z.infer<typeof documentTemplateInputSchema>;

// ─── Registre des documents émis ───────────────────────────────────────────────

export const GENERATED_DOCUMENT_STATUSES = ['valid', 'expired', 'revoked'] as const;
export type GeneratedDocumentStatus = (typeof GENERATED_DOCUMENT_STATUSES)[number];
export const GENERATED_DOCUMENT_STATUS_LABELS: Record<GeneratedDocumentStatus, string> = {
  valid: 'Valide',
  expired: 'Expiré',
  revoked: 'Révoqué',
};

export interface GeneratedDocumentDto {
  id: string;
  number: string;
  templateKey: string;
  title: string;
  studentId: string | null;
  holderName: string;
  issuedAt: string;
  validUntil: string | null;
  status: GeneratedDocumentStatus;
  revokedAt: string | null;
  revokeReason: string | null;
  issuedByName: string | null;
  verificationUrl: string;
}

export const generatedDocumentListQuerySchema = listQuerySchema.extend({
  studentId: uuidSchema.optional(),
  templateKey: z.string().trim().max(100).optional(),
  status: z.enum(GENERATED_DOCUMENT_STATUSES).optional(),
});
export type GeneratedDocumentListQuery = z.infer<typeof generatedDocumentListQuerySchema>;

export const revokeDocumentSchema = z.object({ reason: required(500) });
export type RevokeDocumentInput = z.infer<typeof revokeDocumentSchema>;

/** Génération directe depuis la fiche étudiant (agent habilité). */
export const issueStudentDocumentSchema = z.object({
  templateKey: z.enum(STUDENT_DOCUMENT_KEYS, { error: 'Choisissez un document.' }),
  purpose: optionalText(300),
});
export type IssueStudentDocumentInput = z.infer<typeof issueStudentDocumentSchema>;

/** Cartes d'une classe (planche imprimable). */
export const cardBatchSchema = z.object({ classId: uuidSchema });
export type CardBatchInput = z.infer<typeof cardBatchSchema>;

/** Carte d'un étudiant : au titre d'une classe (et de son année), sinon de l'année de travail. */
export const studentCardSchema = z.object({ classId: uuidSchema.optional() }).default({});
export type StudentCardInput = z.infer<typeof studentCardSchema>;

// ─── Vérification publique ─────────────────────────────────────────────────────

/** Ce que montre /verifier/<code> : aucune donnée confidentielle (nom partiellement masqué). */
export interface PublicVerificationDto {
  status: GeneratedDocumentStatus;
  title: string;
  number: string;
  institutionName: string;
  institutionCity: string | null;
  holderName: string;
  issuedAt: string;
  validUntil: string | null;
  revokedAt: string | null;
}

// ─── Demandes de documents ─────────────────────────────────────────────────────

export const DOCUMENT_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type DocumentRequestStatus = (typeof DOCUMENT_REQUEST_STATUSES)[number];
export const DOCUMENT_REQUEST_STATUS_LABELS: Record<DocumentRequestStatus, string> = {
  pending: 'En attente',
  approved: 'Délivrée',
  rejected: 'Refusée',
  cancelled: 'Annulée',
};

export const createDocumentRequestSchema = z.object({
  studentId: uuidSchema,
  templateKey: z.enum(REQUESTABLE_DOCUMENT_KEYS, { error: 'Choisissez un document.' }),
  purpose: optionalText(300),
  copies: z.coerce.number().int().min(1, 'Au moins 1.').max(10, '10 au maximum.').default(1),
});
export type CreateDocumentRequestInput = z.infer<typeof createDocumentRequestSchema>;

export const reviewDocumentRequestSchema = z
  .object({
    decision: z.enum(['approve', 'reject']),
    note: optionalText(500),
    /** Relevé ou attestation : document déjà émis (délibérations) remis à l'étudiant. */
    documentId: uuidSchema.optional(),
  })
  .refine((v) => v.decision === 'approve' || !!v.note, {
    path: ['note'],
    message: 'Indiquez le motif du refus.',
  });
export type ReviewDocumentRequestInput = z.infer<typeof reviewDocumentRequestSchema>;

export const documentRequestListQuerySchema = listQuerySchema.extend({
  status: z.enum(DOCUMENT_REQUEST_STATUSES).optional(),
  studentId: uuidSchema.optional(),
});
export type DocumentRequestListQuery = z.infer<typeof documentRequestListQuerySchema>;

export interface DocumentRequestDto {
  id: string;
  studentId: string;
  studentName: string;
  matricule: string;
  templateKey: RequestableDocumentKey;
  purpose: string | null;
  copies: number;
  status: DocumentRequestStatus;
  requestedById: string | null;
  requestedByName: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  documentId: string | null;
  createdAt: string;
}
