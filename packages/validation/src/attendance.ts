import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';
import type { ScheduleSessionDto } from './schedules';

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

/** Entier facultatif venant d'un formulaire : '' ou null = non renseigné. */
const optionalInt = (min: number, max: number, message: string) =>
  z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z.coerce.number().int(message).min(min, message).max(max, message).nullable(),
  );

// ─── Statuts ───────────────────────────────────────────────────────────────────

export const ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'excused'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Présent',
  absent: 'Absent',
  late: 'En retard',
  excused: 'Excusé',
};

export const ATTENDANCE_METHODS = ['manual', 'qr', 'supervisor'] as const;
export type AttendanceMethod = (typeof ATTENDANCE_METHODS)[number];
export const ATTENDANCE_METHOD_LABELS: Record<AttendanceMethod, string> = {
  manual: 'Appel de l’enseignant',
  qr: 'QR code',
  supervisor: 'Surveillance',
};

export const JUSTIFICATION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type JustificationStatus = (typeof JUSTIFICATION_STATUSES)[number];
export const JUSTIFICATION_STATUS_LABELS: Record<JustificationStatus, string> = {
  pending: 'À examiner',
  approved: 'Accepté',
  rejected: 'Refusé',
};

// ─── Appel ─────────────────────────────────────────────────────────────────────

const lateMinutes = optionalInt(1, 600, 'Retard : de 1 à 600 minutes.');

const entry = z
  .object({
    studentId: uuidSchema,
    status: z.enum(ATTENDANCE_STATUSES, { error: 'Statut invalide.' }),
    lateMinutes: lateMinutes.optional(),
    note: optionalText(300),
  })
  .refine((v) => v.status !== 'late' || (v.lateMinutes ?? 0) > 0, {
    path: ['lateMinutes'],
    message: 'Indiquez les minutes de retard.',
  });

/** Appel complet d'une séance : une ligne par étudiant de la liste. */
export const takeAttendanceSchema = z.object({
  records: z.array(entry).min(1, 'La liste d’appel est vide.').max(500),
});
export type TakeAttendanceInput = z.infer<typeof takeAttendanceSchema>;

/** Correction d'une ligne après verrouillage (motif obligatoire, tracée). */
export const correctRecordSchema = z
  .object({
    status: z.enum(ATTENDANCE_STATUSES, { error: 'Statut invalide.' }),
    lateMinutes: lateMinutes.optional(),
    reason: required(500),
  })
  .refine((v) => v.status !== 'late' || (v.lateMinutes ?? 0) > 0, {
    path: ['lateMinutes'],
    message: 'Indiquez les minutes de retard.',
  });
export type CorrectRecordInput = z.infer<typeof correctRecordSchema>;

export const openQrSchema = z.object({
  minutes: z.coerce.number().int().min(1).max(60).default(10),
});
export type OpenQrInput = z.infer<typeof openQrSchema>;

export const qrScanSchema = z.object({ token: required(300) });
export type QrScanInput = z.infer<typeof qrScanSchema>;

export const attendanceDayQuerySchema = z.object({ date: isoDateSchema.optional() });
export type AttendanceDayQuery = z.infer<typeof attendanceDayQuerySchema>;

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  excused: number;
}

/** Séance du jour avec l'état de son appel (« Mes cours du jour », interface de surveillance). */
export interface AttendanceCourseDto {
  session: ScheduleSessionDto;
  attendanceSessionId: string | null;
  takenAt: string | null;
  locksAt: string | null;
  summary: AttendanceSummary | null;
}

export interface AttendanceSheetStudent {
  studentId: string;
  matricule: string;
  firstName: string;
  lastName: string;
  hasPhoto: boolean;
  recordId: string | null;
  status: AttendanceStatus | null;
  lateMinutes: number | null;
  method: AttendanceMethod | null;
  note: string | null;
  justified: boolean;
  corrections: number;
}

/** Feuille d'appel d'une séance. */
export interface AttendanceSheetDto {
  session: ScheduleSessionDto;
  attendanceSessionId: string | null;
  takenAt: string | null;
  takenByName: string | null;
  locksAt: string;
  locked: boolean;
  /** L'utilisateur peut faire ou modifier l'appel avant verrouillage. */
  canTake: boolean;
  /** L'utilisateur peut corriger après verrouillage (motif tracé). */
  canCorrect: boolean;
  qrOpenUntil: string | null;
  students: AttendanceSheetStudent[];
  summary: AttendanceSummary;
}

export interface QrTokenDto {
  token: string;
  /** QR (PNG en data URL) de l'adresse de pointage `/pointer?t=…`. */
  image: string;
  /** Le jeton change toutes les 30 secondes. */
  expiresAt: string;
  openUntil: string;
}

export interface QrScanResultDto {
  status: AttendanceStatus;
  lateMinutes: number | null;
  subjectName: string;
  className: string;
  date: string;
  startTime: string;
}

export interface AttendanceCorrectionDto {
  id: string;
  oldStatus: AttendanceStatus | null;
  newStatus: AttendanceStatus;
  oldLateMinutes: number | null;
  newLateMinutes: number | null;
  reason: string;
  createdAt: string;
  createdByName: string | null;
}

// ─── Dossier étudiant ──────────────────────────────────────────────────────────

export const studentAttendanceQuerySchema = z.object({
  academicYearId: uuidSchema.optional(),
});
export type StudentAttendanceQuery = z.infer<typeof studentAttendanceQuerySchema>;

export interface StudentAttendanceRecordDto {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  status: AttendanceStatus;
  lateMinutes: number | null;
  method: AttendanceMethod;
  justified: boolean;
  corrected: boolean;
}

export interface AttendanceTotals extends AttendanceSummary {
  sessions: number;
  /** Absences non justifiées. */
  unjustifiedAbsences: number;
  /** Taux d'absence non justifiée, en % (entier). */
  absenceRate: number;
}

export interface AttendanceAlertDto {
  kind: AttendanceAlertKind;
  value: number;
  threshold: number;
  createdAt: string;
}

export interface StudentAttendanceDto {
  studentId: string;
  totals: AttendanceTotals;
  records: StudentAttendanceRecordDto[];
  alerts: AttendanceAlertDto[];
}

// ─── Justificatifs ─────────────────────────────────────────────────────────────

/** Champs du dépôt (multipart : le fichier est facultatif). */
export const justificationSchema = z
  .object({
    studentId: uuidSchema,
    fromDate: isoDateSchema,
    toDate: isoDateSchema,
    reason: required(1000),
  })
  .refine((v) => v.toDate >= v.fromDate, {
    path: ['toDate'],
    message: 'La fin doit suivre le début.',
  })
  .refine((v) => Date.parse(v.toDate) - Date.parse(v.fromDate) <= 92 * 86_400_000, {
    path: ['toDate'],
    message: 'Trois mois au plus.',
  });
export type JustificationInput = z.infer<typeof justificationSchema>;

export const reviewJustificationSchema = z
  .object({
    decision: z.enum(['approved', 'rejected'], { error: 'Décision invalide.' }),
    note: optionalText(500),
  })
  .refine((v) => v.decision === 'approved' || !!v.note, {
    path: ['note'],
    message: 'Indiquez le motif du refus.',
  });
export type ReviewJustificationInput = z.infer<typeof reviewJustificationSchema>;

export const justificationListQuerySchema = listQuerySchema.extend({
  status: z.enum(JUSTIFICATION_STATUSES).optional(),
  studentId: uuidSchema.optional(),
});
export type JustificationListQuery = z.infer<typeof justificationListQuerySchema>;

export interface JustificationDto {
  id: string;
  studentId: string;
  studentName: string;
  matricule: string;
  fromDate: string;
  toDate: string;
  reason: string;
  hasFile: boolean;
  status: JustificationStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  createdAt: string;
  createdByName: string | null;
  /** Lignes d'appel excusées par le justificatif. */
  excusedRecords: number;
}

// ─── Règles : délai de verrouillage et seuils ──────────────────────────────────

export const attendanceSettingsSchema = z.object({
  lockDelayHours: z.coerce
    .number()
    .int('Nombre entier d’heures.')
    .min(0, 'De 0 à 720 heures.')
    .max(720, 'De 0 à 720 heures.'),
  qrLateAfterMinutes: z.coerce
    .number()
    .int('Nombre entier de minutes.')
    .min(0, 'De 0 à 240 minutes.')
    .max(240, 'De 0 à 240 minutes.'),
});
export type AttendanceSettingsInput = z.infer<typeof attendanceSettingsSchema>;
export type AttendanceSettingsDto = AttendanceSettingsInput;

export const ATTENDANCE_ALERT_KINDS = ['absences', 'absence_rate', 'lates'] as const;
export type AttendanceAlertKind = (typeof ATTENDANCE_ALERT_KINDS)[number];
export const ATTENDANCE_ALERT_LABELS: Record<AttendanceAlertKind, string> = {
  absences: 'Absences non justifiées',
  absence_rate: 'Taux d’absence',
  lates: 'Retards',
};

export const thresholdSchema = z
  .object({
    programId: uuidSchema.nullish(),
    maxAbsences: optionalInt(1, 1000, 'Nombre entier positif.').optional(),
    maxAbsenceRate: optionalInt(1, 100, 'Pourcentage de 1 à 100.').optional(),
    maxLates: optionalInt(1, 1000, 'Nombre entier positif.').optional(),
  })
  .refine((v) => v.maxAbsences != null || v.maxAbsenceRate != null || v.maxLates != null, {
    path: ['maxAbsences'],
    message: 'Indiquez au moins un seuil.',
  });
export type ThresholdInput = z.infer<typeof thresholdSchema>;

export interface ThresholdDto {
  id: string;
  programId: string | null;
  programName: string | null;
  maxAbsences: number | null;
  maxAbsenceRate: number | null;
  maxLates: number | null;
}

// ─── Statistiques ──────────────────────────────────────────────────────────────

export const attendanceStatsQuerySchema = z
  .object({
    groupBy: z.enum(['class', 'subject', 'student']).default('class'),
    academicYearId: uuidSchema.optional(),
    classId: uuidSchema.optional(),
    subjectId: uuidSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .refine((q) => !q.from || !q.to || q.to >= q.from, {
    path: ['to'],
    message: 'Période invalide.',
  });
export type AttendanceStatsQuery = z.infer<typeof attendanceStatsQuerySchema>;

export interface AttendanceStatsRow extends AttendanceTotals {
  key: string;
  label: string;
}
