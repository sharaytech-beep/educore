import { NUMBERING_TYPES, numberingFormatErrors } from '@educore/shared';
import { z } from 'zod';
import { emailSchema } from './auth';
import { listQuerySchema } from './pagination';

// ─── Outils ────────────────────────────────────────────────────────────────────

const required = (max: number) =>
  z
    .string({ error: 'Ce champ est obligatoire.' })
    .trim()
    .min(1, 'Ce champ est obligatoire.')
    .max(max, `${max} caractères au maximum.`);

/** Texte facultatif : une chaîne vide efface la valeur (null). */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au maximum.`)
    .transform((v) => (v === '' ? null : v))
    .nullish();

const code = z
  .string({ error: 'Le code est obligatoire.' })
  .trim()
  .min(1, 'Le code est obligatoire.')
  .max(20, '20 caractères au maximum.')
  .regex(/^[A-Za-z0-9_-]+$/, 'Lettres, chiffres, tirets et soulignés uniquement.');

const phone = z
  .string()
  .trim()
  .max(30)
  .regex(/^[+0-9 ().-]*$/, "Le numéro de téléphone n'est pas valide.")
  .transform((v) => (v === '' ? null : v))
  .nullish();

const optionalEmail = z.union([z.literal('').transform(() => null), emailSchema]).nullish();

const website = z
  .union([
    z.literal('').transform(() => null),
    z
      .string()
      .trim()
      .max(200)
      .transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`))
      .pipe(z.url({ error: "L'adresse du site n'est pas valide." })),
  ])
  .nullish();

/** Couleur #rrggbb (normalisée en minuscules) ; chaîne vide : retour aux couleurs EDUCORE. */
const brandColor = z
  .union([
    z.literal('').transform(() => null),
    z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^#[0-9a-f]{6}$/, 'Couleur au format #RRGGBB (ex. #670CD7).'),
  ])
  .nullish();

export const uuidSchema = z.uuid({ error: 'Identifiant invalide.' });

/** Date calendaire AAAA-MM-JJ (sans heure ni fuseau). */
export const isoDateSchema = z
  .string({ error: 'La date est obligatoire.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (format AAAA-MM-JJ).')
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, 'Date invalide.');

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Liste avec option d'inclure les éléments archivés. */
export const archivableListQuerySchema = listQuerySchema.extend({
  includeArchived: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});
export type ArchivableListQuery = z.infer<typeof archivableListQuerySchema>;

// ─── Établissement ─────────────────────────────────────────────────────────────

export const LOCALES = ['fr', 'en'] as const;

/** Mise à jour des paramètres (par étapes : chaque champ est facultatif). */
export const updateInstitutionSchema = z
  .object({
    name: required(150),
    officialName: optionalText(250),
    acronym: optionalText(20),
    brandPrimaryColor: brandColor,
    brandAccentColor: brandColor,
    addressLine: optionalText(250),
    city: optionalText(100),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Code pays sur 2 lettres (SN, CI, ML…).'),
    phone,
    email: optionalEmail,
    website,
    legalStatus: optionalText(100),
    ninea: optionalText(30),
    rccm: optionalText(50),
    approvalRef: optionalText(100),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Code devise sur 3 lettres (XOF…).'),
    timezone: z.string().trim().refine(isTimeZone, 'Fuseau horaire inconnu.'),
    locale: z.enum(LOCALES, { error: 'Langue non prise en charge.' }),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Aucune modification envoyée.');
export type UpdateInstitutionInput = z.infer<typeof updateInstitutionSchema>;

// ─── Fichiers ──────────────────────────────────────────────────────────────────

/** Formats d'image acceptés (SVG refusé : il peut contenir du script). */
export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

// ─── Signataires ───────────────────────────────────────────────────────────────

export const signatorySchema = z.object({
  fullName: required(150),
  title: required(150),
  qualification: z
    .string()
    .trim()
    .max(150, '150 caractères au plus.')
    .nullish()
    .transform((v) => v || null),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
});
export const updateSignatorySchema = signatorySchema.partial();
export type SignatoryInput = z.infer<typeof signatorySchema>;
export type UpdateSignatoryInput = z.infer<typeof updateSignatorySchema>;

// ─── Campus, départements, salles ──────────────────────────────────────────────

export const campusSchema = z.object({
  code,
  name: required(150),
  addressLine: optionalText(250),
  city: optionalText(100),
  phone,
  email: optionalEmail,
  managerName: optionalText(150),
  isMain: z.boolean().default(false),
});
export const updateCampusSchema = campusSchema.partial();
export type CampusInput = z.infer<typeof campusSchema>;
export type UpdateCampusInput = z.infer<typeof updateCampusSchema>;

export const departmentSchema = z.object({
  campusId: uuidSchema,
  code,
  name: required(150),
  headName: optionalText(150),
});
export const updateDepartmentSchema = departmentSchema.partial();
export type DepartmentInput = z.infer<typeof departmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;

export const ROOM_TYPES = [
  'amphitheater',
  'classroom',
  'lab',
  'computer_lab',
  'workshop',
  'meeting_room',
  'other',
] as const;
export type RoomType = (typeof ROOM_TYPES)[number];
export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  amphitheater: 'Amphithéâtre',
  classroom: 'Salle de cours',
  lab: 'Laboratoire',
  computer_lab: 'Salle informatique',
  workshop: 'Atelier',
  meeting_room: 'Salle de réunion',
  other: 'Autre',
};

export const roomSchema = z.object({
  campusId: uuidSchema,
  building: optionalText(100),
  /** Bâtiment du campus (module 23b) : son nom remplace le texte libre `building`. */
  buildingId: z.string().uuid('Bâtiment invalide.').nullable().optional(),
  /** Étage : 0 = rez-de-chaussée, négatif = sous-sol. */
  floor: z
    .number({ error: 'Étage invalide.' })
    .int('L’étage est un nombre entier.')
    .min(-5, 'Étage invalide.')
    .max(100, 'Étage invalide.')
    .nullable()
    .optional(),
  name: required(100),
  type: z.enum(ROOM_TYPES, { error: 'Type de salle inconnu.' }),
  capacity: z.coerce
    .number({ error: 'La capacité est obligatoire.' })
    .int('La capacité est un nombre entier.')
    .min(1, 'La capacité doit être d’au moins 1 place.')
    .max(10000, 'Capacité trop grande.'),
});
export const updateRoomSchema = roomSchema.partial();
export type RoomInput = z.infer<typeof roomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

export const roomListQuerySchema = archivableListQuerySchema.extend({
  campusId: uuidSchema.optional(),
  type: z.enum(ROOM_TYPES).optional(),
});
export type RoomListQuery = z.infer<typeof roomListQuerySchema>;

export const buildingSchema = z.object({
  campusId: z.string().uuid('Campus invalide.'),
  name: required(100),
  floors: z
    .number({ error: 'Le nombre de niveaux est obligatoire.' })
    .int('Nombre entier attendu.')
    .min(1, 'Au moins 1 niveau (rez-de-chaussée).')
    .max(100, 'Nombre de niveaux trop grand.'),
  description: optionalText(500),
});
export const updateBuildingSchema = buildingSchema.partial();
export type BuildingInput = z.infer<typeof buildingSchema>;
export type UpdateBuildingInput = z.infer<typeof updateBuildingSchema>;

export const buildingListQuerySchema = archivableListQuerySchema.extend({
  campusId: z.string().uuid().optional(),
});
export type BuildingListQuery = z.infer<typeof buildingListQuerySchema>;

export const departmentListQuerySchema = archivableListQuerySchema.extend({
  campusId: uuidSchema.optional(),
});
export type DepartmentListQuery = z.infer<typeof departmentListQuerySchema>;

// ─── Années et périodes académiques ────────────────────────────────────────────

export const ACADEMIC_YEAR_STATUSES = ['preparation', 'open', 'closed'] as const;
export type AcademicYearStatus = (typeof ACADEMIC_YEAR_STATUSES)[number];
export const ACADEMIC_YEAR_STATUS_LABELS: Record<AcademicYearStatus, string> = {
  preparation: 'En préparation',
  open: 'Ouverte',
  closed: 'Clôturée',
};

export const ACADEMIC_PERIOD_TYPES = [
  'semester',
  'trimester',
  'enrollment',
  'exams',
  'holidays',
  'other',
] as const;
export type AcademicPeriodType = (typeof ACADEMIC_PERIOD_TYPES)[number];
export const ACADEMIC_PERIOD_TYPE_LABELS: Record<AcademicPeriodType, string> = {
  semester: 'Semestre',
  trimester: 'Trimestre',
  enrollment: 'Inscriptions',
  exams: 'Examens',
  holidays: 'Vacances',
  other: 'Autre',
};

/** Vérifie l'ordre des dates : strict (année) ou fin égale au début permise (période d'un jour). */
function checkDateOrder(strict: boolean) {
  return (v: { startDate: string; endDate: string }, ctx: z.RefinementCtx) => {
    if (strict ? v.endDate > v.startDate : v.endDate >= v.startDate) return;
    ctx.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: strict
        ? 'La date de fin doit être postérieure à la date de début.'
        : 'La date de fin ne peut pas précéder la date de début.',
    });
  };
}

export const academicYearSchema = z
  .object({ name: required(30), startDate: isoDateSchema, endDate: isoDateSchema })
  .superRefine(checkDateOrder(true));
export type AcademicYearInput = z.infer<typeof academicYearSchema>;

/** Modification : si une seule date est envoyée, la cohérence est vérifiée par l'API avec l'autre date. */
export const updateAcademicYearSchema = z
  .object({
    name: required(30),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
  })
  .partial();
export type UpdateAcademicYearInput = z.infer<typeof updateAcademicYearSchema>;

export const academicPeriodSchema = z
  .object({
    name: required(100),
    type: z.enum(ACADEMIC_PERIOD_TYPES, { error: 'Type de période inconnu.' }),
    sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
  })
  .superRefine(checkDateOrder(false));
export type AcademicPeriodInput = z.infer<typeof academicPeriodSchema>;

export const updateAcademicPeriodSchema = z
  .object({
    name: required(100),
    type: z.enum(ACADEMIC_PERIOD_TYPES, { error: 'Type de période inconnu.' }),
    sortOrder: z.coerce.number().int().min(0).max(1000),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
  })
  .partial();
export type UpdateAcademicPeriodInput = z.infer<typeof updateAcademicPeriodSchema>;

export const selectAcademicYearSchema = z.object({ academicYearId: uuidSchema });
export type SelectAcademicYearInput = z.infer<typeof selectAcademicYearSchema>;

/** Campus du header (module 05) : null = tous les campus. */
export const selectCampusSchema = z.object({ campusId: uuidSchema.nullable() });
export type SelectCampusInput = z.infer<typeof selectCampusSchema>;

export interface CampusOption {
  id: string;
  name: string;
  code: string;
}

// ─── Numérotation ──────────────────────────────────────────────────────────────

export const NUMBERING_RESETS = ['never', 'yearly', 'academic_year'] as const;
export const NUMBERING_RESET_LABELS: Record<(typeof NUMBERING_RESETS)[number], string> = {
  never: 'Jamais',
  yearly: 'Chaque année civile',
  academic_year: 'Chaque année académique',
};

export const numberingFormatSchema = z
  .string({ error: 'Le format est obligatoire.' })
  .trim()
  .min(1, 'Le format est obligatoire.')
  .max(60, '60 caractères au maximum.')
  .superRefine((value, ctx) => {
    for (const message of numberingFormatErrors(value)) ctx.addIssue({ code: 'custom', message });
  });

export const numberingSequenceSchema = z.object({
  prefix: z
    .string()
    .trim()
    .max(20, '20 caractères au maximum.')
    .regex(/^[A-Za-z0-9/_-]*$/, 'Lettres, chiffres, /, - et _ uniquement.'),
  format: numberingFormatSchema,
  reset: z.enum(NUMBERING_RESETS, { error: 'Réinitialisation inconnue.' }),
});
export type NumberingSequenceInput = z.infer<typeof numberingSequenceSchema>;

export const numberingTypeSchema = z.enum(NUMBERING_TYPES, {
  error: 'Type de numérotation inconnu.',
});

// ─── Réponses de l'API ─────────────────────────────────────────────────────────

export interface InstitutionSettings {
  id: string;
  name: string;
  slug: string;
  officialName: string | null;
  acronym: string | null;
  logoUrl: string | null;
  emblemUrl: string | null;
  /** Fonds de la carte d'étudiant (recto, verso), D-99. */
  cardFrontUrl: string | null;
  cardBackUrl: string | null;
  brandPrimaryColor: string | null;
  brandAccentColor: string | null;
  addressLine: string | null;
  city: string | null;
  country: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  legalStatus: string | null;
  ninea: string | null;
  rccm: string | null;
  approvalRef: string | null;
  currency: string;
  timezone: string;
  locale: string;
  updatedAt: string;
}

export interface SignatoryDto {
  id: string;
  fullName: string;
  title: string;
  qualification: string | null;
  isActive: boolean;
  sortOrder: number;
  signatureUrl: string | null;
  stampUrl: string | null;
}

export interface CampusDto {
  id: string;
  code: string;
  name: string;
  addressLine: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  managerName: string | null;
  isMain: boolean;
  archivedAt: string | null;
  departmentCount: number;
  roomCount: number;
}

export interface DepartmentDto {
  id: string;
  campusId: string;
  campusName: string;
  code: string;
  name: string;
  headName: string | null;
  archivedAt: string | null;
}

export interface RoomDto {
  id: string;
  campusId: string;
  campusName: string;
  building: string | null;
  buildingId: string | null;
  floor: number | null;
  name: string;
  type: RoomType;
  capacity: number;
  archivedAt: string | null;
}

export interface BuildingDto {
  id: string;
  campusId: string;
  campusName: string;
  name: string;
  floors: number;
  description: string | null;
  roomCount: number;
  archivedAt: string | null;
}

export interface AcademicPeriodDto {
  id: string;
  academicYearId: string;
  name: string;
  type: AcademicPeriodType;
  startDate: string;
  endDate: string;
  sortOrder: number;
}

export interface AcademicYearDto {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: AcademicYearStatus;
  isCurrent: boolean;
  closedAt: string | null;
  periods: AcademicPeriodDto[];
}

/** Année proposée dans le sélecteur du header. */
export interface AcademicYearOption {
  id: string;
  name: string;
  status: AcademicYearStatus;
  isCurrent: boolean;
}

export interface NumberingSequenceDto {
  type: (typeof NUMBERING_TYPES)[number];
  label: string;
  configured: boolean;
  prefix: string;
  format: string;
  reset: (typeof NUMBERING_RESETS)[number];
  /** Exemple du prochain numéro (sans consommer le compteur). */
  preview: string;
  /** Dernière valeur du compteur de la période en cours. */
  currentValue: number;
}
