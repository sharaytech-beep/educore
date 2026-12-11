import { z } from 'zod';
import { COURSE_TYPES, type CourseType } from './academics';
import { emailSchema, personNameSchema } from './auth';
import { isoDateSchema, uuidSchema } from './institution';

const queryFlag = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => v === 'true');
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

const optionalEmail = z.union([z.literal('').transform(() => null), emailSchema]).nullish();

/** Montant en FCFA entiers (CLAUDE.md §5.4) : jamais de décimales. */
const fcfa = z.coerce
  .number({ error: 'Montant invalide.' })
  .int('Le montant se saisit en FCFA, sans décimales.')
  .min(0, 'Le montant ne peut pas être négatif.')
  .max(100_000_000, 'Montant trop élevé.');

// ─── Enseignants (module 09) ───────────────────────────────────────────────────

export const TEACHER_STATUSES = ['permanent', 'adjunct'] as const;
export type TeacherStatus = (typeof TEACHER_STATUSES)[number];
export const TEACHER_STATUS_LABELS: Record<TeacherStatus, string> = {
  permanent: 'Permanent',
  adjunct: 'Vacataire',
};

export const teacherSchema = z.object({
  userId: uuidSchema.nullish(),
  employeeNumber: optionalText(40),
  title: optionalText(30),
  firstName: personNameSchema,
  lastName: personNameSchema,
  sex: z.enum(['F', 'M']).nullish(),
  email: optionalEmail,
  phone: optionalText(30),
  status: z.enum(TEACHER_STATUSES).default('adjunct'),
  specialties: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  highestDegree: optionalText(150),
  experienceYears: z.coerce.number().int().min(0).max(70).nullish(),
  departmentId: uuidSchema.nullish(),
  notes: optionalText(2000),
});
export type TeacherInput = z.infer<typeof teacherSchema>;
export const updateTeacherSchema = teacherSchema.partial();
export type UpdateTeacherInput = z.infer<typeof updateTeacherSchema>;

export const teacherListQuerySchema = listQuerySchema.extend({
  status: z.enum(TEACHER_STATUSES).optional(),
  departmentId: uuidSchema.optional(),
  includeArchived: queryFlag,
});
export type TeacherListQuery = z.infer<typeof teacherListQuerySchema>;

export interface TeacherSummaryDto {
  id: string;
  employeeNumber: string | null;
  title: string | null;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: TeacherStatus;
  specialties: string[];
  departmentId: string | null;
  departmentName: string | null;
  userId: string | null;
  hasAccount: boolean;
  archivedAt: string | null;
}

export interface TeacherDetailDto extends TeacherSummaryDto {
  sex: 'F' | 'M' | null;
  highestDegree: string | null;
  experienceYears: number | null;
  notes: string | null;
  userEmail: string | null;
  documents: TeacherDocumentDto[];
  createdAt: string;
}

export const TEACHER_DOCUMENT_KINDS = ['diploma', 'cv', 'id', 'contract', 'other'] as const;
export type TeacherDocumentKind = (typeof TEACHER_DOCUMENT_KINDS)[number];
export const TEACHER_DOCUMENT_KIND_LABELS: Record<TeacherDocumentKind, string> = {
  diploma: 'Diplôme',
  cv: 'CV',
  id: 'Pièce d’identité',
  contract: 'Contrat signé',
  other: 'Autre',
};
export const teacherDocumentFieldsSchema = z.object({
  kind: z.enum(TEACHER_DOCUMENT_KINDS).default('other'),
  label: required(150),
});

export interface TeacherDocumentDto {
  id: string;
  kind: TeacherDocumentKind;
  label: string;
  fileId: string;
  createdAt: string;
}

// ─── Contrats ──────────────────────────────────────────────────────────────────

export const TEACHER_CONTRACT_TYPES = ['permanent', 'fixed_term', 'adjunct'] as const;
export type TeacherContractType = (typeof TEACHER_CONTRACT_TYPES)[number];
export const TEACHER_CONTRACT_TYPE_LABELS: Record<TeacherContractType, string> = {
  permanent: 'CDI (permanent)',
  fixed_term: 'CDD',
  adjunct: 'Vacation',
};

export const teacherContractSchema = z
  .object({
    type: z.enum(TEACHER_CONTRACT_TYPES),
    startDate: isoDateSchema,
    endDate: isoDateSchema.nullish(),
    hourlyRate: fcfa.nullish(),
    annualHours: z.coerce.number().int().min(0).max(3000).nullish(),
    reference: optionalText(60),
    notes: optionalText(1000),
  })
  .refine((c) => !c.endDate || c.endDate >= c.startDate, {
    path: ['endDate'],
    message: 'La date de fin doit suivre la date de début.',
  })
  .refine((c) => c.type !== 'adjunct' || (c.hourlyRate ?? 0) > 0, {
    path: ['hourlyRate'],
    message: 'Un contrat de vacation a un taux horaire.',
  });
export type TeacherContractInput = z.infer<typeof teacherContractSchema>;

export interface TeacherContractDto {
  id: string;
  type: TeacherContractType;
  startDate: string;
  endDate: string | null;
  hourlyRate: number | null;
  annualHours: number | null;
  reference: string | null;
  notes: string | null;
  active: boolean;
}

// ─── Disponibilités ────────────────────────────────────────────────────────────

export const WEEKDAY_LABELS = [
  '',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
] as const;

const hhmm = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, 'Heure au format HH:MM.')
  .transform((v) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3)));

export const availabilitySlotSchema = z
  .object({
    weekday: z.coerce.number().int().min(1).max(7),
    start: hhmm,
    end: hhmm,
  })
  .refine((s) => s.start < s.end, { path: ['end'], message: 'La fin doit suivre le début.' });

/** Remplace l'ensemble des créneaux hebdomadaires d'un enseignant. */
export const weeklyAvailabilitySchema = z.object({
  slots: z.array(availabilitySlotSchema).max(50),
});
export type WeeklyAvailabilityInput = z.infer<typeof weeklyAvailabilitySchema>;

export const unavailabilitySchema = z
  .object({
    startsAt: z.iso.datetime({ offset: true, error: 'Date et heure invalides.' }),
    endsAt: z.iso.datetime({ offset: true, error: 'Date et heure invalides.' }),
    reason: optionalText(300),
  })
  .refine((u) => new Date(u.endsAt) > new Date(u.startsAt), {
    path: ['endsAt'],
    message: 'La fin doit suivre le début.',
  });
export type UnavailabilityInput = z.infer<typeof unavailabilitySchema>;

export interface TeacherAvailabilityDto {
  slots: { id: string; weekday: number; start: string; end: string }[];
  unavailabilities: { id: string; startsAt: string; endsAt: string; reason: string | null }[];
}

// ─── Affectations ──────────────────────────────────────────────────────────────

export const assignmentSchema = z.object({
  teacherId: uuidSchema,
  subjectId: uuidSchema,
  classId: uuidSchema,
  courseType: z.enum(COURSE_TYPES),
  plannedHours: z.coerce.number().int().min(0).max(2000),
  notes: optionalText(500),
});
export type AssignmentInput = z.infer<typeof assignmentSchema>;
export const updateAssignmentSchema = z.object({
  plannedHours: z.coerce.number().int().min(0).max(2000).optional(),
  notes: optionalText(500),
});
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;

export const assignmentListQuerySchema = listQuerySchema.extend({
  teacherId: uuidSchema.optional(),
  classId: uuidSchema.optional(),
  subjectId: uuidSchema.optional(),
  academicYearId: uuidSchema.optional(),
  includeEnded: queryFlag,
});
export type AssignmentListQuery = z.infer<typeof assignmentListQuerySchema>;

/** Volume horaire : prévu, fait (heures validées), en attente de validation, restant. Heures décimales (1,5 = 1 h 30). */
export interface HourVolume {
  planned: number;
  done: number;
  pending: number;
  remaining: number;
}

export interface AssignmentDto extends HourVolume {
  id: string;
  teacherId: string;
  teacherName: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  classId: string;
  className: string;
  academicYearId: string;
  academicYearName: string;
  courseType: CourseType;
  plannedHours: number;
  notes: string | null;
  endedAt: string | null;
}

// ─── Responsables d'UE ─────────────────────────────────────────────────────────

/** Responsable d'une UE dans une classe : saisit les évaluations d'UE (examen, rattrapage d'UE). null = aucun. */
export const unitResponsibleSchema = z.object({
  classId: uuidSchema,
  teachingUnitId: uuidSchema,
  teacherId: uuidSchema.nullable(),
});
export type UnitResponsibleInput = z.infer<typeof unitResponsibleSchema>;

export const unitResponsibleQuerySchema = z.object({ classId: uuidSchema });
export type UnitResponsibleQuery = z.infer<typeof unitResponsibleQuerySchema>;

/** UE de la maquette d'une classe et son responsable éventuel. */
export interface UnitResponsibleDto {
  classId: string;
  teachingUnitId: string;
  unitCode: string;
  unitName: string;
  periodIndex: number;
  periodLabel: string;
  credits: number;
  teacherId: string | null;
  teacherName: string | null;
  /** Enseignants affectés à une matière de l'UE dans cette classe (choix proposés). */
  candidates: { id: string; name: string }[];
}

// ─── Heures réalisées ──────────────────────────────────────────────────────────

export const TEACHING_HOURS_STATUSES = ['pending', 'validated', 'rejected'] as const;
export type TeachingHoursStatus = (typeof TEACHING_HOURS_STATUSES)[number];
export const TEACHING_HOURS_STATUS_LABELS: Record<TeachingHoursStatus, string> = {
  pending: 'À valider',
  validated: 'Validées',
  rejected: 'Rejetées',
};

export const teachingHoursSchema = z.object({
  assignmentId: uuidSchema,
  sessionDate: isoDateSchema,
  minutes: z.coerce
    .number()
    .int()
    .min(15, '15 minutes au minimum.')
    .max(720, '12 heures au maximum.'),
  note: optionalText(500),
});
export type TeachingHoursInput = z.infer<typeof teachingHoursSchema>;

export const reviewHoursSchema = z
  .object({
    ids: z.array(uuidSchema).min(1).max(200),
    decision: z.enum(['validated', 'rejected']),
    note: optionalText(500),
  })
  .refine((r) => r.decision !== 'rejected' || !!r.note, {
    path: ['note'],
    message: 'Indiquez le motif du rejet.',
  });
export type ReviewHoursInput = z.infer<typeof reviewHoursSchema>;

export const hoursListQuerySchema = listQuerySchema.extend({
  teacherId: uuidSchema.optional(),
  assignmentId: uuidSchema.optional(),
  status: z.enum(TEACHING_HOURS_STATUSES).optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
export type HoursListQuery = z.infer<typeof hoursListQuerySchema>;

export interface TeachingHoursDto {
  id: string;
  teacherId: string;
  teacherName: string;
  assignmentId: string;
  subjectName: string;
  className: string;
  courseType: CourseType;
  sessionDate: string;
  minutes: number;
  source: 'manual' | 'schedule';
  status: TeachingHoursStatus;
  note: string | null;
  reviewNote: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  vacationReference: string | null;
}

/** Bilan horaire d'un enseignant sur une année : par affectation, total, service dû et heures complémentaires. */
export interface TeacherWorkloadDto {
  academicYearId: string;
  academicYearName: string;
  assignments: AssignmentDto[];
  total: HourVolume;
  /** Service annuel dû (contrat actif), null si aucun. */
  serviceHours: number | null;
  /** Heures validées au-delà du service dû. */
  overtime: number;
}

// ─── États de vacation ─────────────────────────────────────────────────────────

export const VACATION_STATUSES = ['validated', 'paid', 'cancelled'] as const;
export type VacationStatus = (typeof VACATION_STATUSES)[number];
export const VACATION_STATUS_LABELS: Record<VacationStatus, string> = {
  validated: 'Validé, à payer',
  paid: 'Payé',
  cancelled: 'Annulé',
};

export const vacationPreviewSchema = z
  .object({
    teacherId: uuidSchema,
    periodStart: isoDateSchema,
    periodEnd: isoDateSchema,
  })
  .refine((v) => v.periodEnd >= v.periodStart, {
    path: ['periodEnd'],
    message: 'La fin de période doit suivre le début.',
  });
export type VacationPreviewInput = z.infer<typeof vacationPreviewSchema>;

export const payVacationSchema = z.object({
  paidOn: isoDateSchema.optional(),
  paymentReference: required(80),
});
export type PayVacationInput = z.infer<typeof payVacationSchema>;

export const cancelVacationSchema = z.object({ reason: required(500) });
export type CancelVacationInput = z.infer<typeof cancelVacationSchema>;

export const vacationListQuerySchema = listQuerySchema.extend({
  teacherId: uuidSchema.optional(),
  status: z.enum(VACATION_STATUSES).optional(),
});
export type VacationListQuery = z.infer<typeof vacationListQuerySchema>;

export interface VacationLine {
  contractId: string;
  contractType: TeacherContractType;
  hourlyRate: number;
  minutes: number;
  amount: number;
}

export interface VacationPreviewDto {
  teacherId: string;
  teacherName: string;
  periodStart: string;
  periodEnd: string;
  /** Minutes validées non encore payées dans la période. */
  validatedMinutes: number;
  /** Minutes payables (hors service dû des permanents, hors heures sans contrat rémunéré). */
  billableMinutes: number;
  amount: number;
  lines: VacationLine[];
  hoursIds: string[];
  /** Explications (heures sans contrat, service dû non atteint…). */
  warnings: string[];
}

export interface VacationDto {
  id: string;
  reference: string;
  teacherId: string;
  teacherName: string;
  periodStart: string;
  periodEnd: string;
  minutes: number;
  amount: number;
  lines: VacationLine[];
  status: VacationStatus;
  validatedAt: string;
  validatedByName: string | null;
  paidAt: string | null;
  paymentReference: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}
