import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './institution';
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

const queryFlag = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1')
  .optional();

/** Nombre décimal positif (virgule acceptée), 3 décimales au plus. Rendu en texte pour rester exact. */
export const decimalText = z
  .union([z.number(), z.string()])
  .transform((v) => String(v).trim().replace(',', '.'))
  .refine((v) => /^\d{1,4}(\.\d{1,3})?$/.test(v), {
    message: 'Nombre attendu (3 décimales au plus).',
  });

// ─── Barèmes ───────────────────────────────────────────────────────────────────

export const GRADE_SCALE_KINDS = ['numeric', 'levels'] as const;
export type GradeScaleKind = (typeof GRADE_SCALE_KINDS)[number];

export const gradeScaleLevelSchema = z.object({
  code: z.string().trim().min(1, 'Code obligatoire.').max(10),
  label: required(60),
  /** Valeur sur 1 (1 = note maximale) ; null : non compté dans les moyennes. */
  ratio: z.number().min(0).max(1).nullable(),
});

export const gradeScaleSchema = z
  .object({
    name: required(60),
    kind: z.enum(GRADE_SCALE_KINDS),
    max: decimalText.nullish(),
    isPercent: z.boolean().default(false),
    levels: z.array(gradeScaleLevelSchema).min(2).max(20).nullish(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'numeric') {
      if (!v.max || Number(v.max) <= 0) {
        ctx.addIssue({ code: 'custom', path: ['max'], message: 'Note maximale obligatoire.' });
      }
    } else {
      if (!v.levels) {
        ctx.addIssue({ code: 'custom', path: ['levels'], message: 'Deux niveaux au moins.' });
      } else if (new Set(v.levels.map((l) => l.code.toUpperCase())).size !== v.levels.length) {
        ctx.addIssue({ code: 'custom', path: ['levels'], message: 'Codes de niveau en double.' });
      }
      if (v.isPercent) {
        ctx.addIssue({
          code: 'custom',
          path: ['isPercent'],
          message: 'Réservé aux notes numériques.',
        });
      }
    }
  });
export type GradeScaleInput = z.infer<typeof gradeScaleSchema>;

export interface GradeScaleLevel {
  code: string;
  label: string;
  ratio: number | null;
}

export interface GradeScaleDto {
  id: string;
  name: string;
  kind: GradeScaleKind;
  max: string | null;
  isPercent: boolean;
  levels: GradeScaleLevel[] | null;
  /** Libellé court : « /20 », « % », « A, B, C… ». */
  label: string;
  inUse: boolean;
  archivedAt: string | null;
}

// ─── Évaluations ───────────────────────────────────────────────────────────────

export const ASSESSMENT_TYPES = [
  'homework',
  'quiz',
  'exam',
  'practical',
  'presentation',
  'project',
  'continuous',
  'internship',
] as const;
export type AssessmentType = (typeof ASSESSMENT_TYPES)[number];
export const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  homework: 'Devoir',
  quiz: 'Interrogation',
  exam: 'Examen',
  practical: 'Travaux pratiques',
  presentation: 'Exposé',
  project: 'Projet',
  continuous: 'Contrôle continu',
  internship: 'Évaluation de stage',
};

export const ASSESSMENT_STATUSES = ['draft', 'open', 'closed', 'validated'] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];
export const ASSESSMENT_STATUS_LABELS: Record<AssessmentStatus, string> = {
  draft: 'Brouillon',
  open: 'Saisie ouverte',
  closed: 'Saisie close',
  validated: 'Validée',
};

const oneTarget = (v: { subjectId?: string | null; teachingUnitId?: string | null }) =>
  !!v.subjectId !== !!v.teachingUnitId;
const oneTargetMessage = {
  path: ['subjectId'],
  message: 'Choisissez une matière ou une UE (évaluation d’UE), pas les deux.',
};

const assessmentBase = z.object({
  classId: uuidSchema,
  /** Matière évaluée, ou… */
  subjectId: uuidSchema.nullish(),
  /** …UE évaluée (composante d'UE de la règle : examen d'UE, saisi par le responsable de l'UE). */
  teachingUnitId: uuidSchema.nullish(),
  academicPeriodId: uuidSchema.nullish(),
  title: required(150),
  type: z.enum(ASSESSMENT_TYPES, { error: 'Type invalide.' }),
  /** Clé de composante de la règle de calcul de la formation (cc, exam…). */
  component: z.string().trim().min(1, 'Composante obligatoire.').max(30),
  gradeScaleId: uuidSchema,
  coefficient: decimalText.refine((v) => Number(v) > 0 && Number(v) <= 100, {
    message: 'Coefficient entre 0 et 100.',
  }),
  date: isoDateSchema.nullish(),
  notes: optionalText(1000),
});
export const assessmentSchema = assessmentBase.refine(oneTarget, oneTargetMessage);
export type AssessmentInput = z.infer<typeof assessmentSchema>;
export const updateAssessmentSchema = assessmentBase
  .omit({ classId: true, subjectId: true, teachingUnitId: true })
  .partial();
export type UpdateAssessmentInput = z.infer<typeof updateAssessmentSchema>;

export const assessmentListQuerySchema = listQuerySchema.extend({
  classId: uuidSchema.optional(),
  subjectId: uuidSchema.optional(),
  teachingUnitId: uuidSchema.optional(),
  academicYearId: uuidSchema.optional(),
  examSessionId: uuidSchema.optional(),
  status: z.enum(ASSESSMENT_STATUSES).optional(),
  /** Enseignant : seulement ses évaluations (affectations en cours). */
  mine: queryFlag,
});
export type AssessmentListQuery = z.infer<typeof assessmentListQuerySchema>;

export interface AssessmentDto {
  id: string;
  academicYearId: string;
  academicPeriodId: string | null;
  academicPeriodName: string | null;
  classId: string;
  className: string;
  /** Évaluation de matière (subjectId) ou d'UE (teachingUnitId). */
  level: 'subject' | 'unit';
  subjectId: string | null;
  teachingUnitId: string | null;
  /** Nom de la matière, ou « code — intitulé » de l'UE. */
  subjectName: string;
  examSessionId: string | null;
  examSessionName: string | null;
  retake: boolean;
  title: string;
  type: AssessmentType;
  component: string;
  componentLabel: string | null;
  gradeScale: GradeScaleDto;
  coefficient: string;
  date: string | null;
  status: AssessmentStatus;
  notes: string | null;
  /** Notes saisies / effectif de la classe. */
  graded: number;
  headcount: number;
  validatedAt: string | null;
  validatedByName: string | null;
  createdAt: string;
}

/** Composantes proposées pour une classe : celles de la règle de calcul applicable (module 04). */
export interface AssessmentComponentsDto {
  ruleName: string | null;
  ruleVersion: number | null;
  components: { key: string; label: string; weight: number; level: 'subject' | 'unit' }[];
  /** UE de la maquette de la classe (pour les composantes d'UE). */
  units: { id: string; code: string; name: string; periodIndex: number }[];
}

// ─── Notes ─────────────────────────────────────────────────────────────────────

export const GRADE_STATES = ['graded', 'absent', 'exempt'] as const;
export type GradeState = (typeof GRADE_STATES)[number];
export const GRADE_STATE_LABELS: Record<GradeState, string> = {
  graded: 'Notée',
  absent: 'Absent',
  exempt: 'Dispensé',
};

const gradeValue = z.object({
  state: z.enum(GRADE_STATES),
  value: decimalText.nullish(),
  levelCode: z.string().trim().max(10).nullish(),
});

/** Une cellule de la grille. `clear` efface une note non verrouillée (saisie erronée). */
export const gradeEntrySchema = gradeValue.extend({
  studentId: uuidSchema,
  comment: optionalText(300),
  clear: z.boolean().optional(),
});
export type GradeEntryInput = z.infer<typeof gradeEntrySchema>;

export const saveGradesSchema = z.object({
  entries: z.array(gradeEntrySchema).min(1).max(500),
});
export type SaveGradesInput = z.infer<typeof saveGradesSchema>;

export interface GradeSheetStudent {
  studentId: string;
  matricule: string;
  firstName: string;
  lastName: string;
  hasPhoto: boolean;
  gradeId: string | null;
  state: GradeState | null;
  value: string | null;
  levelCode: string | null;
  comment: string | null;
  locked: boolean;
  /** Demande de correction en attente. */
  pendingCorrection: boolean;
}

export interface GradeSheetDto {
  assessment: AssessmentDto;
  students: GradeSheetStudent[];
  canEnter: boolean;
  canValidate: boolean;
  canRequestCorrection: boolean;
  /** Statistiques sur les notes numériques (barème de l'évaluation). */
  stats: { count: number; mean: string | null; min: string | null; max: string | null };
}

export interface SaveGradesResultDto {
  saved: number;
  errors: { studentId: string; message: string }[];
  sheet: GradeSheetDto;
}

export interface GradeImportResultDto {
  saved: number;
  errors: { row: number; message: string }[];
  sheet: GradeSheetDto;
}

// ─── Corrections ───────────────────────────────────────────────────────────────

export const GRADE_CORRECTION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type GradeCorrectionStatus = (typeof GRADE_CORRECTION_STATUSES)[number];
export const GRADE_CORRECTION_STATUS_LABELS: Record<GradeCorrectionStatus, string> = {
  pending: 'En attente',
  approved: 'Approuvée',
  rejected: 'Refusée',
};

export const gradeCorrectionSchema = gradeValue.extend({
  gradeId: uuidSchema,
  reason: required(500),
});
export type GradeCorrectionInput = z.infer<typeof gradeCorrectionSchema>;

export const reviewGradeCorrectionSchema = z
  .object({
    status: z.enum(['approved', 'rejected']),
    note: optionalText(500),
  })
  .refine((v) => v.status === 'approved' || !!v.note, {
    path: ['note'],
    message: 'Indiquez le motif du refus.',
  });
export type ReviewGradeCorrectionInput = z.infer<typeof reviewGradeCorrectionSchema>;

export const gradeCorrectionListQuerySchema = listQuerySchema.extend({
  status: z.enum(GRADE_CORRECTION_STATUSES).optional(),
  assessmentId: uuidSchema.optional(),
});
export type GradeCorrectionListQuery = z.infer<typeof gradeCorrectionListQuerySchema>;

// ─── Réclamations des étudiants (D-108) ─────────────────────────────────────────

export const GRADE_CLAIM_STATUSES = ['pending', 'founded', 'rejected'] as const;
export type GradeClaimStatus = (typeof GRADE_CLAIM_STATUSES)[number];
export const GRADE_CLAIM_STATUS_LABELS: Record<GradeClaimStatus, string> = {
  pending: 'En attente',
  founded: 'Fondée',
  rejected: 'Non fondée',
};

/** Réclamation de l'étudiant sur sa note d'une évaluation validée. */
export const gradeClaimSchema = z.object({
  assessmentId: uuidSchema,
  reason: required(1000),
});
export type GradeClaimInput = z.infer<typeof gradeClaimSchema>;

/** Réponse de l'enseignant ; fondée, elle propose la nouvelle note (correction soumise à la direction). */
export const respondGradeClaimSchema = gradeValue
  .partial()
  .extend({
    decision: z.enum(['founded', 'rejected']),
    response: required(1000),
  })
  .refine((v) => v.decision === 'rejected' || !!v.state, {
    path: ['state'],
    message: 'Indiquez la note corrigée.',
  });
export type RespondGradeClaimInput = z.infer<typeof respondGradeClaimSchema>;

export const gradeClaimListQuerySchema = listQuerySchema.extend({
  status: z.enum(GRADE_CLAIM_STATUSES).optional(),
  studentId: uuidSchema.optional(),
});
export type GradeClaimListQuery = z.infer<typeof gradeClaimListQuerySchema>;

export interface GradeClaimDto {
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  subjectName: string;
  className: string;
  studentId: string;
  studentName: string;
  matricule: string;
  /** Note réclamée, en clair (ex. « 8,5 / 20 », « Absent »). */
  grade: string;
  reason: string;
  status: GradeClaimStatus;
  response: string | null;
  respondedByName: string | null;
  respondedAt: string | null;
  createdAt: string;
  /** Correction proposée (réclamation fondée) et son état. */
  correction: { status: GradeCorrectionStatus; newGrade: string } | null;
  /** L'utilisateur peut répondre (enseignant de la matière, direction). */
  canRespond: boolean;
}

export interface GradeCorrectionDto {
  id: string;
  gradeId: string;
  assessmentId: string;
  assessmentTitle: string;
  className: string;
  subjectName: string;
  studentId: string;
  studentName: string;
  matricule: string;
  old: string;
  new: string;
  reason: string;
  status: GradeCorrectionStatus;
  requestedByName: string | null;
  requestedAt: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}

// ─── Sessions d'examen ─────────────────────────────────────────────────────────

export const EXAM_SESSION_KINDS = ['normal', 'retake'] as const;
export type ExamSessionKind = (typeof EXAM_SESSION_KINDS)[number];
export const EXAM_SESSION_KIND_LABELS: Record<ExamSessionKind, string> = {
  normal: 'Session normale',
  retake: 'Rattrapage',
};

export const examSessionSchema = z
  .object({
    name: required(120),
    kind: z.enum(EXAM_SESSION_KINDS),
    academicPeriodId: uuidSchema.nullish(),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    excludeUnpaid: z.boolean().default(false),
  })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'La fin doit suivre le début.',
  });
export type ExamSessionInput = z.infer<typeof examSessionSchema>;

export interface ExamSessionDto {
  id: string;
  academicYearId: string;
  academicPeriodId: string | null;
  academicPeriodName: string | null;
  name: string;
  kind: ExamSessionKind;
  startDate: string;
  endDate: string;
  excludeUnpaid: boolean;
  status: 'planned' | 'closed';
  papers: number;
  candidates: number;
}

const wallTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure invalide (HH:MM).');

/** Épreuve : crée l'évaluation (type examen) de la matière dans la classe et la planifie. */
export const examPaperSchema = z
  .object({
    classId: uuidSchema,
    subjectId: uuidSchema.nullish(),
    teachingUnitId: uuidSchema.nullish(),
    component: z.string().trim().min(1).max(30),
    gradeScaleId: uuidSchema,
    coefficient: decimalText.default('1'),
    title: optionalText(150),
    date: isoDateSchema,
    startTime: wallTime,
    endTime: wallTime,
    roomId: uuidSchema.nullish(),
    supervisorIds: z.array(uuidSchema).max(10).default([]),
  })
  .refine((v) => v.startTime < v.endTime, {
    path: ['endTime'],
    message: 'La fin doit suivre le début.',
  })
  .refine(oneTarget, oneTargetMessage);
export type ExamPaperInput = z.infer<typeof examPaperSchema>;

export const updateExamPaperSchema = z
  .object({
    date: isoDateSchema,
    startTime: wallTime,
    endTime: wallTime,
    roomId: uuidSchema.nullish(),
    supervisorIds: z.array(uuidSchema).max(10),
  })
  .partial();
export type UpdateExamPaperInput = z.infer<typeof updateExamPaperSchema>;

export interface ExamPaperDto {
  id: string;
  assessmentId: string;
  assessmentStatus: AssessmentStatus;
  title: string;
  classId: string;
  className: string;
  subjectId: string | null;
  teachingUnitId: string | null;
  subjectName: string;
  date: string;
  startTime: string;
  endTime: string;
  roomId: string | null;
  roomName: string | null;
  supervisors: { id: string; name: string }[];
  candidates: number;
}

export interface ExamCandidateDto {
  id: string;
  studentId: string;
  matricule: string;
  firstName: string;
  lastName: string;
  classId: string;
  className: string;
  excluded: boolean;
  exclusionReason: string | null;
}

export const excludeCandidateSchema = z.object({ reason: required(300) });
export type ExcludeCandidateInput = z.infer<typeof excludeCandidateSchema>;

export interface ExamSessionDetail extends ExamSessionDto {
  paperList: ExamPaperDto[];
}

// ─── Moyennes et fiche étudiant ────────────────────────────────────────────────

export interface SubjectAverageDto {
  studentId: string;
  studentName: string;
  matricule: string;
  subjectId: string;
  subjectName: string;
  classId: string;
  /** Notes de composantes données au moteur (barème de la règle). */
  components: Record<string, string | null>;
  retake: string | null;
  average: string | null;
  status: 'validated' | 'failed' | 'incomplete';
  ruleName: string;
  ruleVersion: number;
  computedAt: string;
}

/** Notes des composantes d'UE d'un étudiant (examen d'UE, rattrapage d'UE). */
export interface UnitMarkDto {
  studentId: string;
  studentName: string;
  matricule: string;
  teachingUnitId: string;
  unitName: string;
  classId: string;
  components: Record<string, string | null>;
  retake: string | null;
  ruleName: string;
  ruleVersion: number;
  computedAt: string;
}

export const unitMarksQuerySchema = z.object({
  classId: uuidSchema,
  teachingUnitId: uuidSchema,
});
export type UnitMarksQuery = z.infer<typeof unitMarksQuerySchema>;

export interface StudentGradeLine {
  assessmentId: string;
  title: string;
  type: AssessmentType;
  component: string;
  date: string | null;
  coefficient: string;
  scaleLabel: string;
  status: AssessmentStatus;
  retake: boolean;
  state: GradeState | null;
  value: string | null;
  levelCode: string | null;
  comment: string | null;
  /** Dernière réclamation de l'étudiant sur cette note (D-108). */
  claim: {
    id: string;
    status: GradeClaimStatus;
    reason: string;
    response: string | null;
  } | null;
  /** L'étudiant connecté peut réclamer (note validée, aucune réclamation en attente). */
  canClaim: boolean;
}

export interface StudentGradesDto {
  academicYearId: string | null;
  subjects: {
    subjectId: string;
    subjectName: string;
    className: string;
    grades: StudentGradeLine[];
    average: SubjectAverageDto | null;
  }[];
  /** Évaluations d'UE (examen d'UE). */
  units: {
    teachingUnitId: string;
    unitName: string;
    className: string;
    grades: StudentGradeLine[];
    marks: UnitMarkDto | null;
  }[];
}

export const studentGradesQuerySchema = z.object({ academicYearId: uuidSchema.optional() });
export type StudentGradesQuery = z.infer<typeof studentGradesQuerySchema>;

export const subjectAveragesQuerySchema = z.object({
  classId: uuidSchema,
  subjectId: uuidSchema,
});
export type SubjectAveragesQuery = z.infer<typeof subjectAveragesQuerySchema>;
