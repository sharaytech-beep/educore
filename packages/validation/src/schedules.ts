import { z } from 'zod';
import type { CourseType } from './academics';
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
  .enum(['true', 'false'])
  .optional()
  .transform((v) => v === 'true');

/** Heure murale HH:MM (dans le fuseau de l'établissement). */
export const wallTimeSchema = z
  .string({ error: 'Heure obligatoire.' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure au format HH:MM.');

// ─── Emplois du temps (module 10) ──────────────────────────────────────────────

export const scheduleSchema = z.object({
  classId: uuidSchema,
  academicPeriodId: uuidSchema.nullish(),
  name: optionalText(120),
  notes: optionalText(1000),
});
export type ScheduleInput = z.infer<typeof scheduleSchema>;

export const scheduleListQuerySchema = listQuerySchema.extend({
  classId: uuidSchema.optional(),
  academicYearId: uuidSchema.optional(),
  includeArchived: queryFlag,
});
export type ScheduleListQuery = z.infer<typeof scheduleListQuerySchema>;

export interface ScheduleDto {
  id: string;
  classId: string;
  className: string;
  programId: string;
  academicYearId: string;
  academicYearName: string;
  academicPeriodId: string | null;
  academicPeriodName: string | null;
  name: string;
  startDate: string;
  endDate: string;
  notes: string | null;
  sessionsCount: number;
  archivedAt: string | null;
}

/** Motif pour forcer des avertissements (droit schedules.conflict.override). */
const overrideReason = optionalText(500);

const timeRange = <T extends z.ZodRawShape>(shape: T) =>
  z
    .object({ ...shape, startTime: wallTimeSchema, endTime: wallTimeSchema })
    .refine((v) => (v as { startTime: string }).startTime < (v as { endTime: string }).endTime, {
      path: ['endTime'],
      message: 'La fin doit suivre le début.',
    });

/** Série hebdomadaire : un cours chaque semaine (ou toutes les N semaines) entre deux dates. */
export const seriesSchema = timeRange({
  assignmentId: uuidSchema,
  roomId: uuidSchema.nullish(),
  weekday: z.coerce.number().int().min(1).max(7),
  fromDate: isoDateSchema.optional(),
  untilDate: isoDateSchema.optional(),
  interval: z.coerce.number().int().min(1).max(4).default(1),
  overrideReason,
});
export type SeriesInput = z.infer<typeof seriesSchema>;

/** Séance ponctuelle (rattrapage, cours exceptionnel). */
export const sessionSchema = timeRange({
  assignmentId: uuidSchema,
  roomId: uuidSchema.nullish(),
  date: isoDateSchema,
  topic: optionalText(300),
  overrideReason,
});
export type SessionInput = z.infer<typeof sessionSchema>;

/** Déplacement ou modification d'une séance (devient une exception de sa série). */
export const moveSessionSchema = z
  .object({
    date: isoDateSchema.optional(),
    startTime: wallTimeSchema.optional(),
    endTime: wallTimeSchema.optional(),
    roomId: uuidSchema.nullish(),
    /** Remplacement : autre affectation de la même classe et de la même matière (autre enseignant). */
    assignmentId: uuidSchema.optional(),
    topic: optionalText(300),
    overrideReason,
  })
  .refine((v) => !v.startTime || !v.endTime || v.startTime < v.endTime, {
    path: ['endTime'],
    message: 'La fin doit suivre le début.',
  });
export type MoveSessionInput = z.infer<typeof moveSessionSchema>;

export const cancelSessionSchema = z.object({ reason: required(500) });
export type CancelSessionInput = z.infer<typeof cancelSessionSchema>;

export const completeSessionSchema = z.object({ topic: optionalText(300) });
export type CompleteSessionInput = z.infer<typeof completeSessionSchema>;

export const endSeriesSchema = z.object({
  /** Séances annulées à partir de cette date (incluse). */
  fromDate: isoDateSchema,
  reason: required(500),
});
export type EndSeriesInput = z.infer<typeof endSeriesSchema>;

export const calendarQuerySchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema,
    scheduleId: uuidSchema.optional(),
    classId: uuidSchema.optional(),
    teacherId: uuidSchema.optional(),
    roomId: uuidSchema.optional(),
    programId: uuidSchema.optional(),
    studentId: uuidSchema.optional(),
    includeCancelled: queryFlag,
  })
  .refine((q) => q.to >= q.from, { path: ['to'], message: 'Période invalide.' })
  .refine((q) => Date.parse(q.to) - Date.parse(q.from) <= 92 * 86_400_000, {
    path: ['to'],
    message: 'Trois mois au plus.',
  });
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;

export const SCHEDULE_SESSION_STATUSES = ['planned', 'done', 'cancelled'] as const;
export type ScheduleSessionStatus = (typeof SCHEDULE_SESSION_STATUSES)[number];
export const SCHEDULE_SESSION_STATUS_LABELS: Record<ScheduleSessionStatus, string> = {
  planned: 'Prévue',
  done: 'Faite',
  cancelled: 'Annulée',
};

export interface ScheduleSessionDto {
  id: string;
  scheduleId: string;
  seriesId: string | null;
  assignmentId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  courseType: CourseType;
  teacherId: string;
  teacherName: string;
  classId: string;
  className: string;
  roomId: string | null;
  roomName: string | null;
  /** Date et heures murales dans le fuseau de l'établissement. */
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  status: ScheduleSessionStatus;
  isException: boolean;
  topic: string | null;
  cancelReason: string | null;
  overrideReason: string | null;
  warnings: ScheduleConflict[];
}

export const SCHEDULE_CONFLICT_KINDS = [
  'room',
  'booking',
  'teacher',
  'class',
  'outside_schedule',
  'room_archived',
  'capacity',
  'unavailable',
  'outside_availability',
  'planned_hours',
] as const;
export type ScheduleConflictKind = (typeof SCHEDULE_CONFLICT_KINDS)[number];

/** Conflit détecté par le serveur : bloquant (enregistrement refusé) ou avertissement (forçable avec motif). */
export interface ScheduleConflict {
  kind: ScheduleConflictKind;
  blocking: boolean;
  date: string;
  message: string;
  sessionId?: string;
}

export interface ScheduleCheckDto {
  occurrences: number;
  conflicts: ScheduleConflict[];
}

export interface ScheduleWriteResultDto {
  sessions: ScheduleSessionDto[];
  warnings: ScheduleConflict[];
}

// ─── Réservations de salles ────────────────────────────────────────────────────

export const roomBookingSchema = timeRange({
  roomId: uuidSchema,
  title: required(150),
  date: isoDateSchema,
  notes: optionalText(500),
});
export type RoomBookingInput = z.infer<typeof roomBookingSchema>;

export const roomBookingListQuerySchema = listQuerySchema.extend({
  roomId: uuidSchema.optional(),
  from: isoDateSchema.optional(),
  includeCancelled: queryFlag,
});
export type RoomBookingListQuery = z.infer<typeof roomBookingListQuerySchema>;

export interface RoomBookingDto {
  id: string;
  roomId: string;
  roomName: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  notes: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdByName: string | null;
}
