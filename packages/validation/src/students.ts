import { z } from 'zod';
import { emailSchema, personNameSchema } from './auth';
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

const optionalEmail = z
  .union([emailSchema, z.literal('')])
  .transform((v) => (v === '' ? null : v))
  .nullish();

// ─── Statuts et libellés ───────────────────────────────────────────────────────

export const STUDENT_STATUSES = [
  'pending',
  'active',
  'suspended',
  'dropped_out',
  'graduated',
  'excluded',
  'transferred',
] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];
export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  pending: 'En attente',
  active: 'Actif',
  suspended: 'Suspendu',
  dropped_out: 'Abandon',
  graduated: 'Diplômé',
  excluded: 'Exclu',
  transferred: 'Transféré',
};
export const STUDENT_STATUS_TONES: Record<
  StudentStatus,
  'neutral' | 'info' | 'success' | 'warning' | 'danger'
> = {
  pending: 'warning',
  active: 'success',
  suspended: 'warning',
  dropped_out: 'neutral',
  graduated: 'info',
  excluded: 'danger',
  transferred: 'neutral',
};

/** Changements de statut autorisés (motif obligatoire, historique). */
export const STUDENT_STATUS_TRANSITIONS: Readonly<Record<StudentStatus, readonly StudentStatus[]>> =
  {
    pending: ['active', 'dropped_out'],
    active: ['suspended', 'dropped_out', 'graduated', 'excluded', 'transferred'],
    suspended: ['active', 'dropped_out', 'excluded'],
    dropped_out: ['active'],
    graduated: [],
    excluded: ['active'],
    transferred: [],
  };

export const ENROLLMENT_TYPES = [
  'first',
  're_enrollment',
  'exceptional',
  'transfer',
  'program_change',
  'suspension',
  'reinstatement',
] as const;
export type EnrollmentType = (typeof ENROLLMENT_TYPES)[number];
export const ENROLLMENT_TYPE_LABELS: Record<EnrollmentType, string> = {
  first: 'Première inscription',
  re_enrollment: 'Réinscription',
  exceptional: 'Inscription exceptionnelle',
  transfer: 'Transfert',
  program_change: 'Changement de filière',
  suspension: 'Suspension',
  reinstatement: 'Réintégration',
};

export const ENROLLMENT_STATUSES = ['active', 'completed', 'cancelled'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];
export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  active: 'En cours',
  completed: 'Terminée',
  cancelled: 'Annulée',
};

export const GUARDIAN_RELATIONSHIPS = [
  'father',
  'mother',
  'legal_guardian',
  'sibling',
  'spouse',
  'other',
] as const;
export type GuardianRelationship = (typeof GUARDIAN_RELATIONSHIPS)[number];
export const GUARDIAN_RELATIONSHIP_LABELS: Record<GuardianRelationship, string> = {
  father: 'Père',
  mother: 'Mère',
  legal_guardian: 'Tuteur légal',
  sibling: 'Frère ou sœur',
  spouse: 'Conjoint(e)',
  other: 'Autre',
};

export const STUDENT_DOCUMENT_STATUSES = ['pending', 'validated', 'rejected'] as const;
export type StudentDocumentStatus = (typeof STUDENT_DOCUMENT_STATUSES)[number];
export const STUDENT_DOCUMENT_STATUS_LABELS: Record<StudentDocumentStatus, string> = {
  pending: 'À vérifier',
  validated: 'Validée',
  rejected: 'Refusée',
};

// ─── Dossier ───────────────────────────────────────────────────────────────────

export const studentSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  birthDate: isoDateSchema.nullish(),
  birthPlace: optionalText(120),
  sex: z.enum(['F', 'M']).nullish(),
  nationality: optionalText(80),
  nationalId: optionalText(40),
  address: optionalText(300),
  phone: optionalText(30),
  email: optionalEmail,
  emergencyContactName: optionalText(150),
  emergencyContactPhone: optionalText(30),
  lastDiploma: optionalText(150),
  diplomaYear: z.coerce.number().int().min(1950).max(2100).nullish(),
  previousSchool: optionalText(200),
  /** Catégorie tarifaire (réglages financiers, module 14). */
  category: optionalText(60),
  notes: optionalText(2000),
});
export type StudentInput = z.infer<typeof studentSchema>;
export const updateStudentSchema = studentSchema.partial();
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;

/** Ouverture de l'espace étudiant depuis la fiche : adresse de connexion du compte (module 17). */
export const openStudentAccountSchema = z.object({ email: emailSchema });
export type OpenStudentAccountInput = z.infer<typeof openStudentAccountSchema>;

/** Envoi groupé des invitations (liste des étudiants) : un lot de dossiers à la fois. */
export const openStudentAccountsSchema = z.object({
  studentIds: z.array(uuidSchema).min(1).max(20),
});
export type OpenStudentAccountsInput = z.infer<typeof openStudentAccountsSchema>;

export interface StudentAccountTarget {
  id: string;
  matricule: string;
  name: string;
  email: string | null;
}

/** Bilan avant l'envoi groupé, pour les étudiants de la liste filtrée. */
export interface StudentAccountsPreview {
  /** Dossiers sans compte ni invitation en attente, avec une adresse valable. */
  toInvite: StudentAccountTarget[];
  /** Invitation envoyée et encore valable (à renvoyer si on le demande). */
  pending: StudentAccountTarget[];
  /** Sans adresse e-mail valable dans le dossier : à compléter. */
  withoutEmail: StudentAccountTarget[];
  /** Espace déjà ouvert. */
  linked: number;
  /** Dossiers abandonnés, exclus ou transférés : ignorés. */
  closed: number;
}

export interface OpenStudentAccountsResult {
  results: {
    studentId: string;
    status: 'invited' | 'linked' | 'skipped' | 'error';
    message?: string;
  }[];
}

/** Compte en ligne d'un dossier : adresse du compte relié, ou invitation en attente. */
export interface StudentAccountDto {
  /** Adresse de connexion du compte relié ; null sans compte. */
  email: string | null;
  invitation: { email: string; expiresAt: string } | null;
}

export const enrollmentInputSchema = z.object({
  academicYearId: uuidSchema,
  programId: uuidSchema,
  levelId: uuidSchema,
  classId: uuidSchema,
  specializationId: uuidSchema.nullish(),
  type: z.enum(ENROLLMENT_TYPES).default('first'),
  /** Double cursus : inscription secondaire, en plus de l'inscription principale de l'année. */
  isSecondary: z.boolean().default(false),
  enrolledOn: isoDateSchema.nullish(),
  notes: optionalText(1000),
});
export type EnrollmentInput = z.infer<typeof enrollmentInputSchema>;

export const createStudentSchema = z.object({
  student: studentSchema,
  enrollment: enrollmentInputSchema.optional(),
  /** Créer malgré des dossiers ressemblants (après vérification). */
  confirmDuplicate: z.boolean().default(false),
});
export type CreateStudentInput = z.infer<typeof createStudentSchema>;

export const studentListQuerySchema = listQuerySchema.extend({
  academicYearId: uuidSchema.optional(),
  programId: uuidSchema.optional(),
  levelId: uuidSchema.optional(),
  classId: uuidSchema.optional(),
  campusId: uuidSchema.optional(),
  status: z.enum(STUDENT_STATUSES).optional(),
});
export type StudentListQuery = z.infer<typeof studentListQuerySchema>;

export const duplicateQuerySchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  birthDate: isoDateSchema.optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().optional(),
});
export type DuplicateQuery = z.infer<typeof duplicateQuerySchema>;

export const changeStudentStatusSchema = z.object({
  status: z.enum(STUDENT_STATUSES),
  reason: required(1000),
});
export type ChangeStudentStatusInput = z.infer<typeof changeStudentStatusSchema>;

export const updateEnrollmentSchema = z.object({
  classId: uuidSchema.optional(),
  notes: optionalText(1000),
});
export type UpdateEnrollmentInput = z.infer<typeof updateEnrollmentSchema>;

export const cancelEnrollmentSchema = z.object({ reason: required(1000) });

export const bulkReenrollSchema = z.object({
  academicYearId: uuidSchema,
  items: z
    .array(
      z.object({
        studentId: uuidSchema,
        programId: uuidSchema,
        levelId: uuidSchema,
        classId: uuidSchema,
      }),
    )
    .min(1, 'Choisissez au moins un étudiant.')
    .max(500, '500 étudiants au plus par lot.'),
});
export type BulkReenrollInput = z.infer<typeof bulkReenrollSchema>;

// ─── Tuteurs ───────────────────────────────────────────────────────────────────

export const guardianSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  phone: optionalText(30),
  email: optionalEmail,
  address: optionalText(300),
  profession: optionalText(120),
});
export type GuardianInput = z.infer<typeof guardianSchema>;

const linkRights = {
  relationship: z.enum(GUARDIAN_RELATIONSHIPS),
  isPrimary: z.boolean().default(false),
  canViewResults: z.boolean().default(true),
  canViewAttendance: z.boolean().default(true),
  canViewFinance: z.boolean().default(true),
};

export const guardianLinkSchema = z
  .object({
    guardianId: uuidSchema.optional(),
    guardian: guardianSchema.optional(),
    ...linkRights,
  })
  .refine((v) => !!v.guardianId !== !!v.guardian, {
    message: 'Choisissez un tuteur existant ou saisissez-en un nouveau.',
    path: ['guardian'],
  });
export type GuardianLinkInput = z.infer<typeof guardianLinkSchema>;

export const updateGuardianLinkSchema = z
  .object({ ...linkRights, guardian: guardianSchema.partial() })
  .partial();
export type UpdateGuardianLinkInput = z.infer<typeof updateGuardianLinkSchema>;

// ─── Pièces ────────────────────────────────────────────────────────────────────

export const studentDocumentFieldsSchema = z.object({
  label: required(150),
  code: optionalText(30),
});

export const reviewStudentDocumentSchema = z
  .object({ status: z.enum(['validated', 'rejected']), comment: optionalText(500) })
  .refine((d) => d.status === 'validated' || !!d.comment, {
    path: ['comment'],
    message: 'Indiquez le motif du refus.',
  });
export type ReviewStudentDocumentInput = z.infer<typeof reviewStudentDocumentSchema>;

// ─── Import ────────────────────────────────────────────────────────────────────

/** Colonnes du fichier modèle (Excel ou CSV), dans l'ordre. */
export const STUDENT_IMPORT_COLUMNS = [
  { key: 'lastName', header: 'Nom', required: true },
  { key: 'firstName', header: 'Prénom(s)', required: true },
  { key: 'birthDate', header: 'Date de naissance (JJ/MM/AAAA)', required: false },
  { key: 'birthPlace', header: 'Lieu de naissance', required: false },
  { key: 'sex', header: 'Sexe (F/M)', required: false },
  { key: 'nationality', header: 'Nationalité', required: false },
  { key: 'phone', header: 'Téléphone', required: false },
  { key: 'email', header: 'E-mail', required: false },
  { key: 'address', header: 'Adresse', required: false },
  { key: 'classCode', header: 'Code de la classe', required: false },
] as const;

export const IMPORT_MODES = ['all_or_nothing', 'row_by_row'] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];
export const importModeSchema = z.object({
  mode: z.enum(IMPORT_MODES).default('all_or_nothing'),
  /** Année des inscriptions créées pour les lignes qui indiquent une classe. */
  academicYearId: uuidSchema.optional(),
  /** Classe où inscrire les lignes sans « Code de la classe ». */
  classId: uuidSchema.optional(),
});

/** Effectif d'une filière pour une année : par classe, et inscrits pas encore affectés à une classe. */
export interface ClassCountsDto {
  classes: Record<string, number>;
  unassigned: Record<string, number>;
}

export interface ImportRowReport {
  line: number;
  name: string;
  errors: string[];
  /** Dossiers existants qui ressemblent à la ligne (nom + naissance, téléphone ou e-mail). */
  duplicates: string[];
}

export interface ImportPreview {
  total: number;
  valid: number;
  invalid: number;
  rows: ImportRowReport[];
}

export interface ImportResult {
  created: number;
  enrolled: number;
  skipped: number;
  rows: ImportRowReport[];
}

// ─── Réponses ──────────────────────────────────────────────────────────────────

export interface EnrollmentDto {
  id: string;
  academicYearId: string;
  academicYearName: string;
  programId: string;
  programName: string;
  levelId: string;
  levelName: string;
  classId: string | null;
  className: string | null;
  campusName: string | null;
  type: EnrollmentType;
  status: EnrollmentStatus;
  isSecondary: boolean;
  enrolledOn: string;
  notes: string | null;
  cancelReason: string | null;
}

export interface StudentListItem {
  id: string;
  matricule: string;
  firstName: string;
  lastName: string;
  sex: 'F' | 'M' | null;
  birthDate: string | null;
  phone: string | null;
  email: string | null;
  status: StudentStatus;
  hasPhoto: boolean;
  /** Inscription de l'année demandée (ou la plus récente). */
  enrollment: Pick<
    EnrollmentDto,
    'id' | 'academicYearName' | 'programName' | 'levelName' | 'className' | 'type'
  > | null;
}

export interface GuardianLinkDto {
  id: string;
  guardianId: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  profession: string | null;
  relationship: GuardianRelationship;
  isPrimary: boolean;
  canViewResults: boolean;
  canViewAttendance: boolean;
  canViewFinance: boolean;
  /** Autres étudiants suivis par ce tuteur. */
  otherStudents: { id: string; name: string }[];
}

export interface StudentDocumentDto {
  id: string;
  code: string | null;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: StudentDocumentStatus;
  comment: string | null;
  source: 'admission' | 'upload';
  createdAt: string;
}

export interface StudentStatusHistoryDto {
  id: string;
  fromStatus: StudentStatus | null;
  toStatus: StudentStatus;
  reason: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface StudentDetail extends Omit<StudentListItem, 'enrollment'> {
  birthPlace: string | null;
  nationality: string | null;
  nationalId: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  lastDiploma: string | null;
  diplomaYear: number | null;
  previousSchool: string | null;
  category: string | null;
  notes: string | null;
  photoUrl: string | null;
  applicationId: string | null;
  hasAccount: boolean;
  /** Compte en ligne (espace étudiant), pour ceux qui peuvent modifier le dossier ; null sinon. */
  account: StudentAccountDto | null;
  createdAt: string;
  enrollments: EnrollmentDto[];
  guardians: GuardianLinkDto[];
  documents: StudentDocumentDto[];
  statusHistory: StudentStatusHistoryDto[];
  allowedTransitions: StudentStatus[];
}

export interface DuplicateCandidate {
  id: string;
  matricule: string;
  name: string;
  birthDate: string | null;
  phone: string | null;
  email: string | null;
  /** Ce qui correspond : identité, téléphone, e-mail. */
  reasons: string[];
}

export interface GuardianOption {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}
