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

const markSchema = z.coerce
  .number({ error: 'Nombre attendu.' })
  .min(0, 'Positif ou nul.')
  .max(1000, 'Valeur trop grande.');

// ─── Étapes et décisions (PRD §8.5) ────────────────────────────────────────────

export const DELIBERATION_STATUSES = [
  'entry',
  'verification',
  'entry_closed',
  'computed',
  'prepared',
  'jury',
  'decided',
  'validated',
  'published',
] as const;
export type DeliberationStatus = (typeof DELIBERATION_STATUSES)[number];
export const DELIBERATION_STATUS_LABELS: Record<DeliberationStatus, string> = {
  entry: 'Saisie des notes',
  verification: 'Vérification des notes',
  entry_closed: 'Saisie close',
  computed: 'Moyennes calculées',
  prepared: 'Résultats préparés',
  jury: 'Réunion du jury',
  decided: 'Décisions du jury',
  validated: 'Validation officielle',
  published: 'Résultats publiés',
};

export const DELIBERATION_KINDS = ['period', 'year'] as const;
export type DeliberationKind = (typeof DELIBERATION_KINDS)[number];
export const DELIBERATION_KIND_LABELS: Record<DeliberationKind, string> = {
  period: 'Période (semestre, trimestre)',
  year: 'Année',
};

export const DELIBERATION_SESSIONS = ['normal', 'retake'] as const;
export type DeliberationSession = (typeof DELIBERATION_SESSIONS)[number];
export const DELIBERATION_SESSION_LABELS: Record<DeliberationSession, string> = {
  normal: 'Session normale',
  retake: 'Session de rattrapage',
};

export const DELIBERATION_DECISIONS = [
  'pending',
  'admitted',
  'conditional',
  'retake',
  'adjourned',
  'repeat',
] as const;
export type DeliberationDecision = (typeof DELIBERATION_DECISIONS)[number];
export const DELIBERATION_DECISION_LABELS: Record<DeliberationDecision, string> = {
  pending: 'En attente',
  admitted: 'Admis(e)',
  conditional: 'Validation conditionnelle',
  retake: 'Rattrapage',
  adjourned: 'Ajourné(e)',
  repeat: 'Redoublement',
};

/** Modèles de relevé de notes proposés (D-53) ; chaque établissement en choisit un et peut le modifier. */
export const BULLETIN_TEMPLATES = [
  'deliberations.transcript_components',
  'deliberations.transcript_ranks',
  'deliberations.transcript_summary',
] as const;
export type BulletinTemplate = (typeof BULLETIN_TEMPLATES)[number];
export const BULLETIN_TEMPLATE_LABELS: Record<BulletinTemplate, string> = {
  'deliberations.transcript_components':
    'Relevé détaillé par UE : évaluation formative, sommative, 1re et 2e session',
  'deliberations.transcript_ranks': 'Relevé par UE : moyenne, coefficient et rang par matière',
  'deliberations.transcript_summary':
    'Bulletin par bloc : coefficients, résultats de la classe, absences et récapitulatif annuel',
};

// ─── Réglages ──────────────────────────────────────────────────────────────────

export const deliberationSettingsSchema = z
  .object({
    mentions: z
      .array(z.object({ label: required(60), minAverage: markSchema }))
      .max(10, '10 mentions au plus.'),
    borderlineMargin: markSchema.max(5, '5 points au plus.'),
    retakeEnabled: z.boolean(),
    appreciations: z.array(required(60)).max(20, '20 appréciations au plus.'),
    bulletinTemplate: z.enum(BULLETIN_TEMPLATES),
  })
  .refine((v) => new Set(v.mentions.map((m) => m.minAverage)).size === v.mentions.length, {
    path: ['mentions'],
    message: 'Deux mentions ont le même seuil.',
  });
export type DeliberationSettingsInput = z.infer<typeof deliberationSettingsSchema>;

export interface DeliberationSettingsDto {
  /** Du seuil le plus bas au plus haut. */
  mentions: { label: string; minAverage: number }[];
  borderlineMargin: number;
  retakeEnabled: boolean;
  appreciations: string[];
  bulletinTemplate: BulletinTemplate;
}

// ─── Délibération ──────────────────────────────────────────────────────────────

export const deliberationSchema = z
  .object({
    classId: uuidSchema,
    kind: z.enum(DELIBERATION_KINDS),
    periodIndex: z.coerce.number().int().min(1).max(12).nullish(),
    session: z.enum(DELIBERATION_SESSIONS).default('normal'),
    title: optionalText(150),
  })
  .refine((v) => (v.kind === 'period') === !!v.periodIndex, {
    path: ['periodIndex'],
    message: 'Choisissez la période (et seulement pour une délibération de période).',
  });
export type DeliberationInput = z.infer<typeof deliberationSchema>;

export const deliberationListQuerySchema = listQuerySchema.extend({
  academicYearId: uuidSchema.optional(),
  classId: uuidSchema.optional(),
  status: z.enum(DELIBERATION_STATUSES).optional(),
});
export type DeliberationListQuery = z.infer<typeof deliberationListQuerySchema>;

export const JURY_ROLES = ['president', 'member', 'secretary'] as const;
export type JuryRole = (typeof JURY_ROLES)[number];
export const JURY_ROLE_LABELS: Record<JuryRole, string> = {
  president: 'Président(e)',
  member: 'Membre',
  secretary: 'Secrétaire',
};

/** Jury et réunion (préparation des résultats). */
export const deliberationJurySchema = z.object({
  meetingAt: z.iso.datetime({ offset: true, error: 'Date et heure invalides.' }).nullish(),
  location: optionalText(150),
  members: z
    .array(
      z.object({
        name: required(150),
        role: z.enum(JURY_ROLES),
        teacherId: uuidSchema.nullish(),
      }),
    )
    .max(20, '20 membres au plus.'),
});
export type DeliberationJuryInput = z.infer<typeof deliberationJurySchema>;

/** Réouverture exceptionnelle d'une délibération validée : motif obligatoire. */
export const reopenDeliberationSchema = z.object({ reason: required(1000) });
export type ReopenDeliberationInput = z.infer<typeof reopenDeliberationSchema>;

/** « Refaire » : révocation des relevés, attestations ou diplômes émis, qui reprendront leur numéro (D-103). */
export const DELIBERATION_REISSUE_KINDS = ['bulletin', 'attestation', 'diploma'] as const;
export const revokeDeliberationDocumentsSchema = z.object({
  kind: z.enum(DELIBERATION_REISSUE_KINDS),
  reason: required(500),
});
export type RevokeDeliberationDocumentsInput = z.infer<typeof revokeDeliberationDocumentsSchema>;

/** Décision du jury pour un étudiant (motif obligatoire si elle diffère de la proposition ou s'il y a des points). */
export const juryDecisionSchema = z.object({
  decision: z.enum(DELIBERATION_DECISIONS),
  mention: optionalText(60),
  juryPoints: z.coerce
    .number()
    .positive('Les points de jury sont positifs.')
    .max(5, '5 points au plus.')
    .nullish(),
  reason: optionalText(1000),
  appreciation: optionalText(60),
  observation: optionalText(500),
});
export type JuryDecisionInput = z.infer<typeof juryDecisionSchema>;

/** Réinscription proposée d'après les décisions (module 07). */
export const promotionQuerySchema = z.object({ academicYearId: uuidSchema });
export type PromotionQuery = z.infer<typeof promotionQuerySchema>;

export interface DeliberationDto {
  id: string;
  academicYearId: string;
  academicYearName: string;
  classId: string;
  className: string;
  kind: DeliberationKind;
  periodIndex: number | null;
  periodLabel: string;
  session: DeliberationSession;
  title: string;
  status: DeliberationStatus;
  meetingAt: string | null;
  location: string | null;
  ruleName: string | null;
  ruleVersion: number | null;
  computedAt: string | null;
  validatedAt: string | null;
  publishedAt: string | null;
  reopenCount: number;
  results: number;
  createdAt: string;
}

/** Contrôle avant clôture de la saisie : évaluations non validées et notes manquantes. */
export interface DeliberationCheckDto {
  ready: boolean;
  missingRule: boolean;
  missingCurriculum: boolean;
  /** Matières et UE de la période avec des évaluations encore en saisie (non validées). */
  pendingAssessments: { target: string; title: string; status: string }[];
  /** Matières et UE sans aucune évaluation validée. */
  withoutGrades: string[];
  students: number;
}

export interface DeliberationTransitionDto {
  from: DeliberationStatus;
  to: DeliberationStatus;
  reason: string | null;
  byName: string | null;
  at: string;
}

export interface DeliberationDetail extends DeliberationDto {
  jury: { name: string; role: JuryRole; teacherId: string | null }[];
  check: DeliberationCheckDto;
  /** Étapes possibles depuis l'état courant, selon les droits de l'utilisateur. */
  can: {
    advance: boolean;
    back: boolean;
    edit: boolean;
    validate: boolean;
    publish: boolean;
    reopen: boolean;
    documents: boolean;
  };
  next: DeliberationStatus | null;
  previous: DeliberationStatus | null;
  stats: DeliberationStatsDto | null;
  transitions: DeliberationTransitionDto[];
  minutesDocumentId: string | null;
}

export interface DeliberationStatsDto {
  headcount: number;
  average: number | null;
  min: number | null;
  max: number | null;
  decisions: Partial<Record<DeliberationDecision, number>>;
}

/** Colonne d'UE du tableau de délibération (classe × UE). */
export interface DeliberationUnitColumn {
  id: string;
  code: string;
  name: string;
  credits: number;
  periodLabel: string;
}

export interface DeliberationResultDto {
  id: string;
  studentId: string;
  matricule: string;
  firstName: string;
  lastName: string;
  average: number | null;
  finalAverage: number | null;
  credits: number;
  creditsEarned: number;
  rank: number | null;
  engineStatus: string;
  borderline: boolean;
  proposedDecision: DeliberationDecision;
  proposedMention: string | null;
  decision: DeliberationDecision;
  mention: string | null;
  juryPoints: number | null;
  juryNote: string | null;
  appreciation: string | null;
  observation: string | null;
  absences: number | null;
  locked: boolean;
  /** Moyenne et statut par UE (colonnes du tableau). */
  units: Record<string, { average: number | null; status: string; borderline: boolean }>;
  bulletinDocumentId: string | null;
  attestationDocumentId: string | null;
}

export interface DeliberationSheetDto {
  deliberation: DeliberationDto;
  units: DeliberationUnitColumn[];
  results: DeliberationResultDto[];
  passMark: number;
  mentions: string[];
  appreciations: string[];
}

export interface DeliberationResultChangeDto {
  beforeDecision: DeliberationDecision;
  afterDecision: DeliberationDecision;
  beforeMention: string | null;
  afterMention: string | null;
  beforePoints: number | null;
  afterPoints: number | null;
  reason: string;
  byName: string | null;
  at: string;
}

export interface PromotionProposalDto {
  studentId: string;
  matricule: string;
  name: string;
  decision: DeliberationDecision;
  /** Niveau proposé (suivant, même niveau en cas de redoublement), null : pas de réinscription proposée. */
  programId: string | null;
  levelId: string | null;
  levelName: string | null;
  /** Classes de l'année cible pour ce niveau. */
  classes: { id: string; name: string }[];
}

/** Résultats publiés d'un étudiant (fiche, espace étudiant). */
export interface StudentResultDto {
  deliberationId: string;
  resultId: string;
  kind: DeliberationKind;
  academicYearId: string;
  classId: string;
  title: string;
  academicYearName: string;
  className: string;
  periodLabel: string;
  session: DeliberationSession;
  average: number | null;
  finalAverage: number | null;
  credits: number;
  creditsEarned: number;
  rank: number | null;
  headcount: number | null;
  decision: DeliberationDecision;
  mention: string | null;
  publishedAt: string | null;
  validatedAt: string | null;
  canDownloadBulletin: boolean;
  canDownloadAttestation: boolean;
}

/** Notes d'un étudiant pour une délibération de période (mêmes valeurs que son relevé, rien n'est émis). */
export interface ResultMarksDto {
  title: string;
  periodLabel: string;
  academicYear: string;
  units: {
    index: number;
    code: string;
    name: string;
    credits: number;
    creditsEarned: number;
    average: string;
    statusLabel: string;
    firstSession: string;
    retake: string;
    subjects: { code: string; name: string; mark: string }[];
  }[];
  result: {
    finalAverage: string;
    mention: string;
    credits: number;
    creditsEarned: number;
    decisionLabel: string;
  };
}

// ─── Attestations de réussite d'une promotion (fin de cursus) ───

/**
 * Émission groupée depuis la délibération annuelle de la dernière année : étudiants choisis, numéros
 * `préfixe + rang` (rang de la moyenne de cursus, ex. AA2425LSIO-I_A001) ou, sans préfixe, numérotation des documents
 * de l'établissement.
 */
export const attestationBatchSchema = z.object({
  resultIds: z
    .array(uuidSchema)
    .min(1, 'Choisissez au moins un étudiant.')
    .max(300, 'Au plus 300 attestations par impression.'),
  prefix: z
    .string()
    .trim()
    .max(40, '40 caractères au maximum.')
    .regex(/^[A-Za-z0-9_\-./]*$/, 'Lettres, chiffres et - _ . / seulement.')
    .transform((v) => (v === '' ? null : v))
    .nullish()
    .transform((v) => v ?? null),
});
export type AttestationBatchInput = z.infer<typeof attestationBatchSchema>;

export interface CursusAttestationRowDto {
  resultId: string;
  studentId: string;
  matricule: string;
  lastName: string;
  firstName: string;
  /** Rang dans la promotion (moyenne de cursus décroissante), parmi les admis. */
  rank: number;
  /** Moyenne de cursus : moyenne des semestres validés du cursus ; sinon moyenne de l'année. */
  average: number | null;
  mention: string | null;
  /** Semestres du cursus trouvés (délibérations validées) sur le nombre attendu. */
  periods: number;
  complete: boolean;
  /** Attestation déjà émise : son numéro. */
  number: string | null;
  /** Document révoqué (« Refaire ») : numéro que reprendra le document refait (D-103). */
  previousNumber: string | null;
}

/** Documents de fin de cursus émis en série pour une promotion. */
export type CursusDocumentKind = 'attestation' | 'diploma';

export interface CursusAttestationsDto {
  kind: CursusDocumentKind;
  programName: string;
  academicYearName: string;
  expectedPeriods: number;
  /** La classe est au dernier niveau de la formation (le diplôme peut être délivré). */
  finalLevel: boolean;
  /** Préfixe proposé : « AA » + années + code de la formation + « _A » (attestation) ou « _D » (diplôme). */
  suggestedPrefix: string;
  rows: CursusAttestationRowDto[];
}
