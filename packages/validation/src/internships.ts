import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

/**
 * Modules 21 (stages et entreprises) et 20 (extension santé : services hospitaliers, rotations, carnet de stage).
 * Le carnet ne contient aucune donnée de patient (PRD §12) : notes courtes, jamais d'identifiant.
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

const optionalDate = z
  .union([isoDateSchema, z.literal('')])
  .transform((v) => (v === '' ? null : v))
  .nullish();
const optionalId = z
  .union([uuidSchema, z.literal('')])
  .transform((v) => (v === '' ? null : v))
  .nullish();
const score = z.coerce
  .number({ error: 'Note invalide.' })
  .min(0, 'La note est comprise entre 0 et 20.')
  .max(20, 'La note est comprise entre 0 et 20.');

// ─── Partenaires et encadreurs ───

export const PARTNER_KINDS = ['hospital', 'health_center', 'company', 'other'] as const;
export type PartnerKind = (typeof PARTNER_KINDS)[number];
export const PARTNER_KIND_LABELS: Record<PartnerKind, string> = {
  hospital: 'Hôpital',
  health_center: 'Centre de santé',
  company: 'Entreprise',
  other: 'Autre structure',
};

export const partnerSchema = z
  .object({
    name: required(150),
    kind: z.enum(PARTNER_KINDS, { error: 'Type de partenaire inconnu.' }),
    sector: optionalText(120),
    address: optionalText(250),
    city: optionalText(80),
    contactName: optionalText(120),
    contactPhone: optionalText(40),
    contactEmail: z
      .union([z.email({ error: 'Adresse e-mail invalide.' }), z.literal('')])
      .transform((v) => (v === '' ? null : v))
      .nullish(),
    agreementStart: optionalDate,
    agreementEnd: optionalDate,
    notes: optionalText(2000),
  })
  .refine((v) => !v.agreementStart || !v.agreementEnd || v.agreementEnd >= v.agreementStart, {
    path: ['agreementEnd'],
    message: 'La fin de la convention suit son début.',
  });
export type PartnerInput = z.infer<typeof partnerSchema>;

export const partnerListQuerySchema = listQuerySchema.extend({
  kind: z.enum(PARTNER_KINDS).optional(),
});
export type PartnerListQuery = z.infer<typeof partnerListQuerySchema>;

export interface PartnerDto {
  id: string;
  name: string;
  kind: PartnerKind;
  sector: string | null;
  address: string | null;
  city: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  agreementStart: string | null;
  agreementEnd: string | null;
  /** Convention en cours (dates couvrant aujourd'hui), expirée, ou sans convention. */
  agreementStatus: 'active' | 'expired' | 'none';
  hasAgreementFile: boolean;
  notes: string | null;
  supervisors: number;
  careUnits: number;
  internships: number;
}

export const supervisorSchema = z.object({
  organizationId: uuidSchema,
  firstName: required(80),
  lastName: required(80),
  title: optionalText(120),
  email: z
    .union([z.email({ error: 'Adresse e-mail invalide.' }), z.literal('')])
    .transform((v) => (v === '' ? null : v.toLowerCase()))
    .nullish(),
  phone: optionalText(40),
});
export type SupervisorInput = z.infer<typeof supervisorSchema>;

export interface SupervisorDto {
  id: string;
  organizationId: string;
  organizationName: string;
  firstName: string;
  lastName: string;
  title: string | null;
  email: string | null;
  phone: string | null;
  /** L'encadreur a un compte EDUCORE (espace encadreur). */
  hasAccount: boolean;
}

// ─── Stages ───

export const INTERNSHIP_STATUSES = [
  'planned',
  'ongoing',
  'completed',
  'validated',
  'cancelled',
] as const;
export type InternshipStatus = (typeof INTERNSHIP_STATUSES)[number];
export const INTERNSHIP_STATUS_LABELS: Record<InternshipStatus, string> = {
  planned: 'Prévu',
  ongoing: 'En cours',
  completed: 'Terminé',
  validated: 'Validé',
  cancelled: 'Annulé',
};

export const internshipSchema = z
  .object({
    studentId: uuidSchema,
    organizationId: uuidSchema,
    careUnitId: optionalId,
    supervisorId: optionalId,
    tutorId: optionalId,
    title: required(150),
    objectives: optionalText(3000),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
  })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'La fin du stage suit son début.',
  });
export type InternshipInput = z.infer<typeof internshipSchema>;

export const internshipListQuerySchema = listQuerySchema.extend({
  status: z.enum(INTERNSHIP_STATUSES).optional(),
  organizationId: uuidSchema.optional(),
  careUnitId: uuidSchema.optional(),
  studentId: uuidSchema.optional(),
  classId: uuidSchema.optional(),
  /** Stages qui couvrent cette date (planning des services). */
  on: isoDateSchema.optional(),
});
export type InternshipListQuery = z.infer<typeof internshipListQuerySchema>;

export const internshipStatusSchema = z
  .object({
    status: z.enum(['ongoing', 'completed', 'cancelled']),
    reason: optionalText(500),
  })
  .refine((v) => v.status !== 'cancelled' || !!v.reason, {
    path: ['reason'],
    message: 'Indiquez le motif de l’annulation.',
  });
export type InternshipStatusInput = z.infer<typeof internshipStatusSchema>;

export const internshipEvaluationSchema = z.object({
  score,
  comment: optionalText(2000),
});
export type InternshipEvaluationInput = z.infer<typeof internshipEvaluationSchema>;

export const internshipDefenseSchema = z.object({
  defenseAt: z.iso.datetime({ offset: true, error: 'Date et heure invalides.' }),
  defenseRoom: optionalText(120),
  defenseJury: optionalText(500),
  defenseScore: score.nullish(),
});
export type InternshipDefenseInput = z.infer<typeof internshipDefenseSchema>;

/** Validation du stage : la note finale est arrêtée par le responsable (proposition : moyenne des notes saisies). */
export const internshipValidateSchema = z.object({ finalScore: score });
export type InternshipValidateInput = z.infer<typeof internshipValidateSchema>;

export const INTERNSHIP_ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'excused'] as const;
export type InternshipAttendanceStatus = (typeof INTERNSHIP_ATTENDANCE_STATUSES)[number];
export const INTERNSHIP_ATTENDANCE_LABELS: Record<InternshipAttendanceStatus, string> = {
  present: 'Présent',
  absent: 'Absent',
  late: 'En retard',
  excused: 'Absence justifiée',
};
export const internshipAttendanceSchema = z.object({
  date: isoDateSchema,
  status: z.enum(INTERNSHIP_ATTENDANCE_STATUSES),
  comment: optionalText(300),
});
export type InternshipAttendanceInput = z.infer<typeof internshipAttendanceSchema>;

export interface InternshipDto {
  id: string;
  student: { id: string; matricule: string; firstName: string; lastName: string };
  className: string | null;
  organization: { id: string; name: string; kind: PartnerKind };
  careUnit: { id: string; name: string } | null;
  supervisor: { id: string; name: string } | null;
  tutor: { id: string; name: string } | null;
  title: string;
  objectives: string | null;
  startDate: string;
  endDate: string;
  status: InternshipStatus;
  rotationPlanId: string | null;
  rotationPeriod: number | null;
  hasReport: boolean;
  reportSubmittedAt: string | null;
  supervisorScore: number | null;
  supervisorComment: string | null;
  tutorScore: number | null;
  tutorComment: string | null;
  defenseAt: string | null;
  defenseRoom: string | null;
  defenseJury: string | null;
  defenseScore: number | null;
  finalScore: number | null;
  /** Moyenne des notes saisies (encadreur, tuteur, soutenance), proposée à la validation. */
  proposedScore: number | null;
  cancelReason: string | null;
  /** Ce que le lecteur peut faire sur ce stage. */
  can: {
    manage: boolean;
    evaluateAsSupervisor: boolean;
    evaluateAsTutor: boolean;
    declare: boolean;
  };
}

export interface InternshipAttendanceDto {
  date: string;
  status: InternshipAttendanceStatus;
  comment: string | null;
}

// ─── Extension santé ───

export const careUnitSchema = z.object({
  organizationId: uuidSchema,
  name: required(120),
  capacity: z.coerce
    .number({ error: 'Capacité invalide.' })
    .int('Capacité invalide.')
    .min(1, 'Au moins une place.')
    .max(200, '200 places au plus.'),
  notes: optionalText(1000),
});
export type CareUnitInput = z.infer<typeof careUnitSchema>;

export interface CareUnitDto {
  id: string;
  organizationId: string;
  organizationName: string;
  name: string;
  capacity: number;
  notes: string | null;
  /** Stagiaires présents aujourd'hui. */
  occupancy: number;
}

export const rotationPeriodSchema = z
  .object({ startDate: isoDateSchema, endDate: isoDateSchema })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'La fin de la période suit son début.',
  });

export const rotationPlanSchema = z
  .object({
    classId: uuidSchema,
    title: required(150),
    periods: z
      .array(rotationPeriodSchema)
      .min(1, 'Au moins une période.')
      .max(24, '24 périodes au plus.'),
    careUnitIds: z.array(uuidSchema).min(1, 'Au moins un service.').max(60),
  })
  .refine(
    (v) =>
      [...v.periods]
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .every((p, i, list) => i === 0 || p.startDate > list[i - 1]!.endDate),
    { path: ['periods'], message: 'Les périodes ne doivent pas se chevaucher.' },
  );
export type RotationPlanInput = z.infer<typeof rotationPlanSchema>;

/** Affectation manuelle d'une case de la grille (étudiant × période → service, ou retrait). */
export const rotationAssignSchema = z.object({
  studentId: uuidSchema,
  period: z.coerce.number().int().min(1),
  careUnitId: optionalId,
});
export type RotationAssignInput = z.infer<typeof rotationAssignSchema>;

export interface RotationPlanDto {
  id: string;
  classId: string;
  className: string;
  title: string;
  status: 'draft' | 'published';
  periods: Array<{ index: number; startDate: string; endDate: string }>;
  careUnits: Array<{ id: string; name: string; organizationName: string; capacity: number }>;
  students: Array<{ id: string; matricule: string; firstName: string; lastName: string }>;
  /** Affectations : `${studentId}:${period}` → service. */
  assignments: Record<string, string>;
  /** Dépassements de capacité : service et période concernés (en tenant compte des autres stages). */
  overloads: Array<{ careUnitId: string; period: number; assigned: number; capacity: number }>;
}

export const competencyFrameworkSchema = z.object({
  name: required(150),
  programId: optionalId,
  levelRank: z.coerce.number().int().min(1).max(10).nullish(),
  competencies: z
    .array(
      z.object({
        code: required(20),
        name: required(200),
        acts: z
          .array(
            z.object({
              name: required(200),
              mode: z.enum(['observe', 'perform']),
              targetCount: z.coerce.number().int().min(1).max(100).default(1),
            }),
          )
          .max(60),
      }),
    )
    .min(1, 'Au moins une compétence.')
    .max(40),
});
export type CompetencyFrameworkInput = z.infer<typeof competencyFrameworkSchema>;

export interface CompetencyFrameworkDto {
  id: string;
  name: string;
  programId: string | null;
  programName: string | null;
  levelRank: number | null;
  validated: boolean;
  competencies: Array<{
    id: string;
    code: string;
    name: string;
    acts: Array<{ id: string; name: string; mode: 'observe' | 'perform'; targetCount: number }>;
  }>;
}

export const LOGBOOK_NOTE_MAX = 300;
export const logbookEntrySchema = z.object({
  actId: uuidSchema,
  date: isoDateSchema,
  mode: z.enum(['observed', 'performed']),
  count: z.coerce.number().int().min(1).max(100).default(1),
  note: optionalText(LOGBOOK_NOTE_MAX),
});
export type LogbookEntryInput = z.infer<typeof logbookEntrySchema>;

export const logbookReviewSchema = z
  .object({
    decision: z.enum(['validated', 'rejected']),
    comment: optionalText(500),
  })
  .refine((v) => v.decision === 'validated' || !!v.comment, {
    path: ['comment'],
    message: 'Expliquez le refus à l’étudiant.',
  });
export type LogbookReviewInput = z.infer<typeof logbookReviewSchema>;

export const COMPETENCY_LEVELS = ['not_acquired', 'in_progress', 'acquired'] as const;
export type CompetencyLevel = (typeof COMPETENCY_LEVELS)[number];
export const COMPETENCY_LEVEL_LABELS: Record<CompetencyLevel, string> = {
  not_acquired: 'Non acquise',
  in_progress: 'En cours d’acquisition',
  acquired: 'Acquise',
};
export const competencyEvaluationSchema = z.object({
  competencyId: uuidSchema,
  level: z.enum(COMPETENCY_LEVELS),
  comment: optionalText(500),
});
export type CompetencyEvaluationInput = z.infer<typeof competencyEvaluationSchema>;

export interface LogbookDto {
  internshipId: string;
  student: { id: string; firstName: string; lastName: string; matricule: string };
  framework: { id: string; name: string } | null;
  competencies: Array<{
    id: string;
    code: string;
    name: string;
    level: CompetencyLevel | null;
    levelComment: string | null;
    acts: Array<{
      id: string;
      name: string;
      mode: 'observe' | 'perform';
      targetCount: number;
      /** Actes validés (somme des nombres). */
      validated: number;
      pending: number;
    }>;
    /** Avancement de la compétence : actes validés / visés, plafonné à 100 %. */
    progress: number;
  }>;
  entries: Array<{
    id: string;
    actId: string;
    actName: string;
    date: string;
    mode: 'observed' | 'performed';
    count: number;
    note: string | null;
    status: 'declared' | 'validated' | 'rejected';
    reviewComment: string | null;
    reviewedAt: string | null;
  }>;
  /** Avancement global du carnet (0 à 100). */
  progress: number;
  can: { declare: boolean; review: boolean };
}
