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
export const courseMaterialSchema = z.object({
  classId: uuidSchema,
  subjectId: z
    .union([uuidSchema, z.literal('')])
    .transform((v) => (v === '' ? null : v))
    .nullish(),
  title: required(200),
  description: optionalText(2000),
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
}
