import { z } from 'zod';
import { emailSchema, passwordSchema, personNameSchema } from './auth';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

// ─── Outils ────────────────────────────────────────────────────────────────────

const required = (max: number) =>
  z
    .string({ error: 'Ce champ est obligatoire.' })
    .trim()
    .min(1, 'Ce champ est obligatoire.')
    .max(max, `${max} caractères au maximum.`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au maximum.`)
    .transform((v) => (v === '' ? null : v))
    .nullish();

/** Montant FCFA : entier positif ou nul (D-14), saisi en nombre ou en texte. */
export const fcfaAmountSchema = z.coerce
  .number({ error: 'Montant : nombre attendu.' })
  .int('Montant en FCFA, sans décimales.')
  .min(0, 'Le montant ne peut pas être négatif.')
  .max(100_000_000, 'Montant trop élevé.');

// ─── Statuts et libellés ───────────────────────────────────────────────────────

export const CAMPAIGN_STATUSES = ['draft', 'published', 'closed', 'archived'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: 'Brouillon',
  published: 'Publiée',
  closed: 'Clôturée',
  archived: 'Archivée',
};

/** Statuts d'une candidature (PRD §2.3). */
export const APPLICATION_STATUSES = [
  'draft',
  'submitted',
  'pending_payment',
  'under_review',
  'incomplete',
  'shortlisted',
  'accepted',
  'refused',
  'waitlisted',
  'cancelled',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'Brouillon',
  submitted: 'Soumise',
  pending_payment: 'En attente de paiement',
  under_review: 'En cours d’étude',
  incomplete: 'Dossier incomplet',
  shortlisted: 'Présélectionnée',
  accepted: 'Acceptée',
  refused: 'Refusée',
  waitlisted: 'Liste d’attente',
  cancelled: 'Annulée',
};
export const APPLICATION_STATUS_TONES: Record<
  ApplicationStatus,
  'neutral' | 'info' | 'success' | 'warning' | 'danger'
> = {
  draft: 'neutral',
  submitted: 'info',
  pending_payment: 'warning',
  under_review: 'info',
  incomplete: 'warning',
  shortlisted: 'info',
  accepted: 'success',
  refused: 'danger',
  waitlisted: 'warning',
  cancelled: 'neutral',
};

/**
 * Machine à états : changements de statut qu'un agent (admissions.application.update_status) peut faire à la main.
 * Les décisions (acceptée, refusée, liste d'attente) passent par la validation d'une décision ; le dépôt, le
 * paiement des frais et le retrait par le candidat ont leurs propres actions.
 */
export const MANUAL_TRANSITIONS: Readonly<Record<ApplicationStatus, readonly ApplicationStatus[]>> =
  {
    draft: [],
    submitted: ['under_review', 'incomplete', 'cancelled'],
    pending_payment: ['cancelled'],
    under_review: ['incomplete', 'shortlisted', 'cancelled'],
    incomplete: ['under_review', 'cancelled'],
    shortlisted: ['under_review', 'cancelled'],
    accepted: ['cancelled'],
    refused: [],
    waitlisted: ['cancelled'],
    cancelled: [],
  };

/** Statuts à partir desquels une décision peut être prise. */
export const DECIDABLE_STATUSES: readonly ApplicationStatus[] = [
  'under_review',
  'shortlisted',
  'waitlisted',
];

/** Statuts où le candidat peut encore modifier son dossier. */
export const EDITABLE_BY_APPLICANT: readonly ApplicationStatus[] = ['draft', 'incomplete'];

/** Statuts dont le candidat peut se retirer. */
export const WITHDRAWABLE: readonly ApplicationStatus[] = [
  'draft',
  'submitted',
  'pending_payment',
  'under_review',
  'incomplete',
  'shortlisted',
  'waitlisted',
  'accepted',
];

export const DECISIONS = ['accepted', 'refused', 'waitlisted'] as const;
export type AdmissionDecisionKind = (typeof DECISIONS)[number];
export const DECISION_LABELS: Record<AdmissionDecisionKind, string> = {
  accepted: 'Admission',
  refused: 'Refus',
  waitlisted: 'Liste d’attente',
};

export const DOCUMENT_FORMATS = ['pdf', 'jpeg', 'png', 'webp'] as const;
export type DocumentFormat = (typeof DOCUMENT_FORMATS)[number];
export const DOCUMENT_FORMAT_LABELS: Record<DocumentFormat, string> = {
  pdf: 'PDF',
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
};

export const APPLICATION_DOCUMENT_STATUSES = ['pending', 'accepted', 'rejected'] as const;
export type ApplicationDocumentStatus = (typeof APPLICATION_DOCUMENT_STATUSES)[number];
export const APPLICATION_DOCUMENT_STATUS_LABELS: Record<ApplicationDocumentStatus, string> = {
  pending: 'À vérifier',
  accepted: 'Conforme',
  rejected: 'À remplacer',
};

export const SEXES = ['F', 'M'] as const;
export const SEX_LABELS: Record<(typeof SEXES)[number], string> = { F: 'Féminin', M: 'Masculin' };

export const ADMISSION_LETTERS = [
  'acknowledgement',
  'convocation',
  'admission',
  'refusal',
] as const;
export type AdmissionLetter = (typeof ADMISSION_LETTERS)[number];
export const ADMISSION_LETTER_LABELS: Record<AdmissionLetter, string> = {
  acknowledgement: 'Accusé de réception',
  convocation: 'Convocation',
  admission: 'Lettre d’admission',
  refusal: 'Lettre de refus',
};

// ─── Campagnes ─────────────────────────────────────────────────────────────────

export const evaluationCriterionSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{0,19}$/, 'Clé : minuscules, chiffres et soulignés.'),
  label: required(80),
  max: z.coerce.number().int().min(1, 'Barème : au moins 1.').max(100, 'Barème : 100 au plus.'),
});
export type EvaluationCriterion = z.infer<typeof evaluationCriterionSchema>;

const campaignBase = z.object({
  academicYearId: uuidSchema,
  title: required(150),
  description: optionalText(2000),
  conditions: optionalText(5000),
  opensOn: isoDateSchema,
  /** Absente ou nulle : admissions en continu (pas de date de clôture). */
  closesOn: isoDateSchema.nullable().optional(),
  applicationFee: fcfaAmountSchema.default(0),
  criteria: z
    .array(evaluationCriterionSchema)
    .max(12, '12 critères au plus.')
    .refine((c) => new Set(c.map((x) => x.key)).size === c.length, 'Clés de critères en double.')
    .default([]),
});

export const campaignSchema = campaignBase.refine((c) => !c.closesOn || c.closesOn >= c.opensOn, {
  path: ['closesOn'],
  message: 'La clôture doit suivre l’ouverture.',
});
export type CampaignInput = z.infer<typeof campaignSchema>;
export const updateCampaignSchema = campaignBase
  .omit({ academicYearId: true })
  .partial()
  .refine((c) => !c.opensOn || !c.closesOn || c.closesOn >= c.opensOn, {
    path: ['closesOn'],
    message: 'La clôture doit suivre l’ouverture.',
  });
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;

export const campaignProgramsSchema = z.object({
  programs: z
    .array(
      z.object({
        programId: uuidSchema,
        levelId: uuidSchema.nullish(),
        capacity: z.coerce.number().int().min(1).max(10_000).nullish(),
      }),
    )
    .max(100)
    .refine(
      (p) => new Set(p.map((x) => x.programId)).size === p.length,
      'Une formation figure deux fois.',
    ),
});
export type CampaignProgramsInput = z.infer<typeof campaignProgramsSchema>;

export const campaignListQuerySchema = listQuerySchema.extend({
  status: z.enum(CAMPAIGN_STATUSES).optional(),
  academicYearId: uuidSchema.optional(),
});
export type CampaignListQuery = z.infer<typeof campaignListQuerySchema>;

// ─── Pièces exigées ────────────────────────────────────────────────────────────

const requiredDocumentBase = z.object({
  programId: uuidSchema.nullish(),
  code: z
    .string()
    .trim()
    .min(1, 'Le code est obligatoire.')
    .max(30)
    .regex(/^[A-Za-z0-9_.-]+$/, 'Lettres, chiffres, points, tirets et soulignés uniquement.'),
  label: required(150),
  description: optionalText(500),
  isRequired: z.boolean().default(true),
  acceptedFormats: z
    .array(z.enum(DOCUMENT_FORMATS))
    .min(1, 'Au moins un format.')
    .default(['pdf', 'jpeg', 'png']),
  maxSizeMb: z.coerce.number().int().min(1).max(20).default(5),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});
export const requiredDocumentSchema = requiredDocumentBase;
export type RequiredDocumentInput = z.infer<typeof requiredDocumentSchema>;
export const updateRequiredDocumentSchema = requiredDocumentBase
  .omit({ programId: true })
  .partial();
export type UpdateRequiredDocumentInput = z.infer<typeof updateRequiredDocumentSchema>;

// ─── Candidatures (candidat) ───────────────────────────────────────────────────

export const applicantRegisterSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
  password: passwordSchema,
  /** Champ piège invisible (anti-spam) : rempli par les robots seulement. */
  website: z.string().max(200).optional(),
});
export type ApplicantRegisterInput = z.infer<typeof applicantRegisterSchema>;

export const startApplicationSchema = z.object({ campaignId: uuidSchema });

/**
 * Demande d'admission rapide (formulaire du site de l'établissement) : le compte candidat est créé avec l'e-mail,
 * le dossier est déposé aussitôt ; les pièces justificatives s'ajoutent ensuite depuis l'espace candidat.
 */
export const quickApplicationSchema = z.object({
  campaignId: uuidSchema,
  programId: uuidSchema,
  campusId: uuidSchema.nullish(),
  firstName: personNameSchema,
  lastName: personNameSchema,
  birthDate: isoDateSchema,
  birthPlace: z.string().trim().min(1, 'Lieu de naissance obligatoire.').max(120),
  email: emailSchema,
  phone: z.string().trim().min(6, 'Téléphone obligatoire.').max(30),
  sex: z.enum(['F', 'M'], { error: 'Sexe obligatoire.' }),
  nationality: z.string().trim().min(2, 'Pays obligatoire.').max(80),
  lastDiploma: z.string().trim().min(2, 'Diplôme obligatoire.').max(150),
  consent: z.literal(true, { error: 'Acceptez la politique de confidentialité.' }),
  /** Champ piège invisible (anti-spam) : rempli par les robots seulement. */
  website: z.string().max(200).optional(),
});
export type QuickApplicationInput = z.infer<typeof quickApplicationSchema>;

const year = z.coerce.number().int().min(1950, 'Année invalide.').max(2100, 'Année invalide.');

/** Brouillon : tout est facultatif ; les champs obligatoires sont vérifiés au dépôt. */
export const applicationDraftSchema = z
  .object({
    programId: uuidSchema.nullable(),
    /** Campus souhaité (exigé au dépôt quand l'établissement en a plusieurs). */
    campusId: uuidSchema.nullable(),
    /** Acceptation de la politique de confidentialité et des conditions générales (exigée au dépôt). */
    consent: z.boolean(),
    firstName: personNameSchema,
    lastName: personNameSchema,
    birthDate: isoDateSchema.nullable(),
    birthPlace: optionalText(120),
    sex: z.enum(SEXES).nullable(),
    nationality: optionalText(80),
    address: optionalText(300),
    phone: optionalText(30),
    email: emailSchema,
    lastDiploma: optionalText(150),
    diplomaYear: year.nullable(),
    previousSchool: optionalText(200),
    diplomaSeries: optionalText(80),
    diplomaAverage: z.coerce
      .number()
      .min(0, 'Moyenne positive.')
      .max(100, 'Moyenne invalide.')
      .nullable(),
    motivation: optionalText(3000),
  })
  .partial();
export type ApplicationDraftInput = z.infer<typeof applicationDraftSchema>;

/** Champs exigés au dépôt du dossier. */
export const SUBMIT_REQUIRED_FIELDS = [
  ['programId', 'Formation souhaitée'],
  ['firstName', 'Prénom'],
  ['lastName', 'Nom'],
  ['birthDate', 'Date de naissance'],
  ['birthPlace', 'Lieu de naissance'],
  ['sex', 'Sexe'],
  ['nationality', 'Nationalité'],
  ['phone', 'Téléphone'],
  ['email', 'Adresse e-mail'],
  ['lastDiploma', 'Dernier diplôme obtenu'],
  ['diplomaYear', 'Année d’obtention'],
  ['previousSchool', 'Établissement précédent'],
] as const;

export const withdrawSchema = z.object({ reason: optionalText(500) });

// ─── Candidatures (back-office) ────────────────────────────────────────────────

export const applicationListQuerySchema = listQuerySchema.extend({
  campaignId: uuidSchema.optional(),
  programId: uuidSchema.optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  /** Seulement les dossiers dont je suis évaluateur. */
  mine: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type ApplicationListQuery = z.infer<typeof applicationListQuerySchema>;

export const changeStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  reason: optionalText(1000),
  /** Motif communiqué au candidat (sinon note interne). */
  visibleToApplicant: z.boolean().default(true),
});
export type ChangeStatusInput = z.infer<typeof changeStatusSchema>;

export const reviewDocumentSchema = z
  .object({
    status: z.enum(['accepted', 'rejected']),
    comment: optionalText(500),
  })
  .refine((d) => d.status === 'accepted' || !!d.comment, {
    path: ['comment'],
    message: 'Indiquez au candidat ce qui ne va pas.',
  });
export type ReviewDocumentInput = z.infer<typeof reviewDocumentSchema>;

export const confirmFeeSchema = z.object({
  reference: required(80),
});
export type ConfirmFeeInput = z.infer<typeof confirmFeeSchema>;

export const assignReviewersSchema = z.object({
  userIds: z.array(uuidSchema).max(10, '10 évaluateurs au plus.'),
});
export type AssignReviewersInput = z.infer<typeof assignReviewersSchema>;

export const reviewSchema = z.object({
  scores: z.record(z.string(), z.coerce.number().min(0)).default({}),
  recommendation: z.enum(DECISIONS).nullable().default(null),
  comment: optionalText(3000),
  submit: z.boolean().default(false),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

export const proposeDecisionSchema = z.object({
  decision: z.enum(DECISIONS),
  reason: optionalText(1000),
});
export type ProposeDecisionInput = z.infer<typeof proposeDecisionSchema>;

export const validateDecisionSchema = z
  .object({
    approve: z.boolean(),
    reason: optionalText(1000),
  })
  .refine((d) => d.approve || !!d.reason, {
    path: ['reason'],
    message: 'Indiquez pourquoi la décision est écartée.',
  });
export type ValidateDecisionInput = z.infer<typeof validateDecisionSchema>;

export const letterSchema = z.object({
  /** Convocation : date, heure et lieu de l'entretien ou de l'épreuve. */
  date: isoDateSchema.nullish(),
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Heure au format HH:MM.')
    .nullish(),
  place: optionalText(200),
  note: optionalText(1000),
});
export type LetterInput = z.infer<typeof letterSchema>;

// ─── Réponses ──────────────────────────────────────────────────────────────────

export interface CampaignProgramDto {
  programId: string;
  programName: string;
  levelId: string | null;
  levelName: string | null;
  capacity: number | null;
}

export interface CampaignDto {
  id: string;
  academicYearId: string;
  academicYearName: string;
  title: string;
  description: string | null;
  conditions: string | null;
  opensOn: string;
  /** Nulle : admissions en continu. */
  closesOn: string | null;
  /** FCFA, en texte (D-14). */
  applicationFee: string;
  criteria: EvaluationCriterion[];
  status: CampaignStatus;
  /** Publiée et dans ses dates : reçoit des candidatures. */
  isOpen: boolean;
  programs: CampaignProgramDto[];
  applicationCount: number;
}

export interface CampaignDetail extends CampaignDto {
  countsByStatus: Partial<Record<ApplicationStatus, number>>;
}

export interface RequiredDocumentDto {
  id: string;
  programId: string | null;
  programName: string | null;
  code: string;
  label: string;
  description: string | null;
  isRequired: boolean;
  acceptedFormats: DocumentFormat[];
  maxSizeMb: number;
  sortOrder: number;
}

export interface ApplicationDocumentDto {
  id: string;
  requiredDocumentId: string | null;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: ApplicationDocumentStatus;
  comment: string | null;
  createdAt: string;
}

export interface ApplicationHistoryDto {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  reason: string | null;
  visibleToApplicant: boolean;
  actorName: string | null;
  createdAt: string;
}

export interface ApplicationListItem {
  id: string;
  number: string | null;
  status: ApplicationStatus;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  campaignId: string;
  campaignTitle: string;
  programId: string | null;
  programName: string | null;
  submittedAt: string | null;
  feeAmount: string;
  feePaid: boolean;
  /** Décision proposée, en attente de validation. */
  pendingDecision: AdmissionDecisionKind | null;
  converted: boolean;
}

/** Ce que voit le candidat : jamais les évaluations ni les notes internes. */
export interface ApplicantApplicationDto {
  id: string;
  number: string | null;
  status: ApplicationStatus;
  campaign: Pick<CampaignDto, 'id' | 'title' | 'closesOn' | 'applicationFee' | 'isOpen'>;
  programId: string | null;
  programName: string | null;
  levelName: string | null;
  campusId: string | null;
  campusName: string | null;
  /** Date d'acceptation de la politique de confidentialité et des conditions générales. */
  consentedAt: string | null;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  birthPlace: string | null;
  sex: (typeof SEXES)[number] | null;
  nationality: string | null;
  address: string | null;
  phone: string | null;
  email: string;
  lastDiploma: string | null;
  diplomaYear: number | null;
  previousSchool: string | null;
  diplomaSeries: string | null;
  diplomaAverage: number | null;
  motivation: string | null;
  feeAmount: string;
  feePaid: boolean;
  submittedAt: string | null;
  documents: ApplicationDocumentDto[];
  requiredDocuments: RequiredDocumentDto[];
  history: ApplicationHistoryDto[];
  canEdit: boolean;
  canWithdraw: boolean;
}

export interface ApplicationReviewDto {
  id: string;
  reviewerUserId: string;
  reviewerName: string;
  scores: Record<string, number>;
  total: number | null;
  recommendation: AdmissionDecisionKind | null;
  comment: string | null;
  submittedAt: string | null;
}

export interface AdmissionDecisionDto {
  id: string;
  decision: AdmissionDecisionKind;
  reason: string | null;
  proposedByName: string | null;
  proposedAt: string;
  validatedByName: string | null;
  validatedAt: string | null;
  superseded: boolean;
}

export interface ApplicationDetail extends ApplicantApplicationDto {
  campaignCriteria: EvaluationCriterion[];
  feeReference: string | null;
  feePaidAt: string | null;
  convertedAt: string | null;
  studentId: string | null;
  /** Présent seulement avec admissions.application.review. */
  reviews: ApplicationReviewDto[] | null;
  decisions: AdmissionDecisionDto[];
  allowedTransitions: ApplicationStatus[];
}

export interface PublicCampaignDto {
  id: string;
  title: string;
  description: string | null;
  conditions: string | null;
  opensOn: string;
  /** Nulle : admissions en continu. */
  closesOn: string | null;
  applicationFee: string;
  academicYearName: string;
  programs: { id: string; name: string; levelName: string | null }[];
}

export interface PublicAdmissionsDto {
  institution: { name: string; slug: string; city: string | null; logoUrl: string | null };
  campaigns: PublicCampaignDto[];
  /** Campus proposés au candidat (le choix est exigé quand il y en a plusieurs). */
  campuses: { id: string; name: string; city: string | null }[];
}

export interface ReviewerOption {
  id: string;
  name: string;
}

/** Charge de l'événement `admission.accepted` (consommé par le module 07). */
export interface AdmissionAcceptedPayload {
  applicationId: string;
  applicationNumber: string | null;
  applicantUserId: string;
  academicYearId: string;
  programId: string;
  levelId: string | null;
  identity: {
    firstName: string;
    lastName: string;
    birthDate: string | null;
    birthPlace: string | null;
    sex: 'F' | 'M' | null;
    nationality: string | null;
    address: string | null;
    phone: string | null;
    email: string;
  };
  academic: {
    lastDiploma: string | null;
    diplomaYear: number | null;
    previousSchool: string | null;
    diplomaSeries: string | null;
    diplomaAverage: number | null;
  };
  documents: { fileId: string; label: string; code: string | null }[];
}
