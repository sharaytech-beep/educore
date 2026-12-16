import { z } from 'zod';
import { emailSchema } from './auth';
import { uuidSchema } from './institution';
import { listQuerySchema } from './pagination';
import type { GuardianRelationship } from './students';

/**
 * Module 17 : portails étudiant, enseignant et parent (PRD Modules 16, 17, 18). Profil du compte connecté, champs
 * personnels modifiables par l'étudiant (PRD §8 règle 13), confidentialité de l'étudiant majeur, supports de cours.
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

// ─── Profil du compte connecté ─────────────────────────────────────────────────

/** Droits d'un lien parent ou tuteur (module 07). */
export interface GuardianRights {
  results: boolean;
  attendance: boolean;
  finance: boolean;
}

export interface PortalStudentDto {
  id: string;
  matricule: string;
  firstName: string;
  lastName: string;
  hasPhoto: boolean;
  /** Dossier « diplômé » : l'espace anciens (module 23c) s'affiche dans le portail. */
  graduated: boolean;
  /** Inscription active (principale), `null` hors inscription. */
  enrollment: {
    academicYearId: string;
    academicYearName: string;
    programName: string;
    levelName: string;
    classId: string | null;
    className: string | null;
  } | null;
}

export interface PortalChildDto extends PortalStudentDto {
  linkId: string;
  relationship: GuardianRelationship;
  rights: GuardianRights;
}

export interface PortalMeDto {
  /** Portails accessibles au compte, dans l'ordre de préférence de la redirection après connexion. */
  portals: ('student' | 'teacher' | 'guardian')[];
  /** Le compte a aussi un rôle de personnel (direction, scolarité…) : il garde le back-office comme accueil. */
  staff: boolean;
  student: PortalStudentDto | null;
  children: PortalChildDto[];
  teacher: { id: string; name: string } | null;
}

/** Rôles par défaut des portails (les autres rôles donnent accès au back-office). */
export const PORTAL_ROLE_CODES = ['student', 'teacher', 'guardian'] as const;

/** Accueil de chaque portail (redirection après connexion). */
export const PORTAL_HOMES: Record<PortalMeDto['portals'][number], string> = {
  student: '/etudiant',
  teacher: '/enseignant',
  guardian: '/parent',
};

// ─── Champs personnels de l'étudiant (PRD §8 règle 13) ─────────────────────────

export const SELF_EDITABLE_FIELDS = [
  'address',
  'phone',
  'email',
  'emergencyContactName',
  'emergencyContactPhone',
] as const;

export const selfProfileSchema = z
  .object({
    address: optionalText(300),
    phone: optionalText(30),
    email: z
      .union([emailSchema, z.literal('')])
      .transform((v) => (v === '' ? null : v))
      .nullish(),
    emergencyContactName: optionalText(150),
    emergencyContactPhone: optionalText(30),
  })
  .strict();
export type SelfProfileInput = z.infer<typeof selfProfileSchema>;

export interface SelfProfileDto {
  studentId: string;
  matricule: string;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  /** Majeur et confidentialité ouverte par l'établissement : peut restreindre l'accès de ses tuteurs. */
  canRestrictGuardians: boolean;
  guardians: {
    linkId: string;
    firstName: string;
    lastName: string;
    relationship: GuardianRelationship;
    rights: GuardianRights;
  }[];
}

export const guardianRightsSchema = z
  .object({
    results: z.boolean().optional(),
    attendance: z.boolean().optional(),
    finance: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Aucun droit à modifier.' });
export type GuardianRightsInput = z.infer<typeof guardianRightsSchema>;

// ─── Réglages des portails ─────────────────────────────────────────────────────

export const portalSettingsSchema = z.object({
  /** L'étudiant majeur peut restreindre l'accès de ses parents ou tuteurs. */
  adultPrivacy: z.boolean(),
  majorityAge: z.coerce
    .number({ error: 'Âge invalide.' })
    .int('Âge invalide.')
    .min(15, '15 ans au minimum.')
    .max(25, '25 ans au maximum.'),
});
export type PortalSettingsInput = z.infer<typeof portalSettingsSchema>;
export type PortalSettingsDto = PortalSettingsInput;

// ─── Supports de cours ─────────────────────────────────────────────────────────

export const MATERIAL_MAX_BYTES = 25 * 1024 * 1024;

/** Champs du dépôt (multipart, avec le fichier `file`). */
export const COURSE_MATERIAL_KINDS = ['material', 'exercise'] as const;
export type CourseMaterialKind = (typeof COURSE_MATERIAL_KINDS)[number];
export const COURSE_MATERIAL_KIND_LABELS: Record<CourseMaterialKind, string> = {
  material: 'Support de cours',
  exercise: 'Exercice à rendre',
};

export const courseMaterialSchema = z
  .object({
    classId: uuidSchema,
    subjectId: z
      .union([uuidSchema, z.literal('')])
      .transform((v) => (v === '' ? null : v))
      .nullish(),
    title: required(200),
    description: optionalText(2000),
    kind: z.enum(COURSE_MATERIAL_KINDS).default('material'),
    /** Exercice : date limite de rendu (facultative). */
    dueAt: z
      .union([z.iso.datetime({ offset: true, error: 'Date et heure invalides.' }), z.literal('')])
      .transform((v) => (v === '' ? null : v))
      .nullish(),
  })
  .refine((v) => v.kind === 'exercise' || !v.dueAt, {
    path: ['dueAt'],
    message: 'Seul un exercice a une date limite.',
  });
export type CourseMaterialInput = z.infer<typeof courseMaterialSchema>;

export const courseMaterialListQuerySchema = listQuerySchema.extend({
  classId: uuidSchema.optional(),
  subjectId: uuidSchema.optional(),
});
export type CourseMaterialListQuery = z.infer<typeof courseMaterialListQuerySchema>;

export interface CourseMaterialDto {
  id: string;
  classId: string;
  className: string;
  subjectId: string | null;
  subjectName: string | null;
  title: string;
  description: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  authorName: string;
  createdAt: string;
  /** L'utilisateur peut retirer ce support (auteur ou droit complet). */
  canDelete: boolean;
  kind: CourseMaterialKind;
  dueAt: string | null;
  /** Exercice, vu par l'étudiant : son rendu (null s'il n'a pas rendu). */
  mySubmission: MaterialSubmissionDto | null;
  /** Exercice, vu par l'enseignant ou la direction : rendus reçus sur l'effectif de la classe. */
  submissions: { submitted: number; total: number } | null;
}

/** Rendu d'un exercice par l'étudiant (fichier joint en multipart). */
export const materialSubmissionSchema = z.object({ comment: optionalText(1000) });
export type MaterialSubmissionInput = z.infer<typeof materialSubmissionSchema>;

/** Commentaire de l'enseignant sur un rendu. */
export const submissionFeedbackSchema = z.object({ feedback: required(2000) });
export type SubmissionFeedbackInput = z.infer<typeof submissionFeedbackSchema>;

export interface MaterialSubmissionDto {
  id: string;
  studentId: string;
  fileName: string;
  comment: string | null;
  submittedAt: string;
  late: boolean;
  feedback: string | null;
  reviewedAt: string | null;
  reviewerName: string | null;
}

/** Rendus d'un exercice : tous les étudiants de la classe, rendu ou non. */
export interface MaterialSubmissionsDto {
  material: CourseMaterialDto;
  rows: {
    studentId: string;
    matricule: string;
    name: string;
    submission: MaterialSubmissionDto | null;
  }[];
}
