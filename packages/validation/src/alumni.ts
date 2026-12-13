import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

// ─── Module 23c — Anciens étudiants (PRD module 20) ───────────────────────────

const text = (max: number) => z.string().trim().min(1, 'Champ obligatoire.').max(max);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();
const optionalEmail = z
  .string()
  .trim()
  .max(200)
  .transform((v) => (v === '' ? null : v.toLowerCase()))
  .refine((v) => v === null || z.string().email().safeParse(v).success, 'Adresse e-mail invalide.')
  .nullable()
  .optional();
const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .transform((v) => (v === '' ? null : v))
  .refine(
    (v) => v === null || /^https:\/\/[^\s]+$/.test(v),
    'Adresse web invalide (elle doit commencer par https://).',
  )
  .nullable()
  .optional();

/** En dessous de ce nombre de réponses, une statistique d'insertion n'est pas affichée (on reconnaîtrait les personnes). */
export const ALUMNI_STATS_MIN_RESPONSES = 5;

export const ALUMNI_SOURCES = ['deliberation', 'manual', 'import'] as const;
export type AlumniSourceKey = (typeof ALUMNI_SOURCES)[number];
export const ALUMNI_SOURCE_LABELS: Record<AlumniSourceKey, string> = {
  deliberation: 'Délibération',
  manual: 'Saisie',
  import: 'Import',
};

export const ALUMNI_SITUATIONS = [
  'employed',
  'self_employed',
  'job_seeking',
  'further_studies',
  'other',
] as const;
export type AlumniSituationKey = (typeof ALUMNI_SITUATIONS)[number];
export const ALUMNI_SITUATION_LABELS: Record<AlumniSituationKey, string> = {
  employed: 'En poste',
  self_employed: 'À son compte',
  job_seeking: 'En recherche d’emploi',
  further_studies: 'En poursuite d’études',
  other: 'Autre situation',
};
/** Situations comptées comme une insertion professionnelle. */
export const ALUMNI_INSERTED: readonly AlumniSituationKey[] = ['employed', 'self_employed'];

export const ALUMNI_OFFER_KINDS = ['job', 'internship'] as const;
export type AlumniOfferKindKey = (typeof ALUMNI_OFFER_KINDS)[number];
export const ALUMNI_OFFER_KIND_LABELS: Record<AlumniOfferKindKey, string> = {
  job: 'Emploi',
  internship: 'Stage',
};

export const ALUMNI_OFFER_STATUSES = ['draft', 'published', 'closed'] as const;
export type AlumniOfferStatusKey = (typeof ALUMNI_OFFER_STATUSES)[number];
export const ALUMNI_OFFER_STATUS_LABELS: Record<AlumniOfferStatusKey, string> = {
  draft: 'Brouillon',
  published: 'Publiée',
  closed: 'Close',
};

// ─── Diplômés ───

/** Confirmation par la scolarité des étudiants proposés « à diplômer » (les noms décochés restent en attente). */
export const graduateConfirmSchema = z.object({
  items: z
    .array(z.object({ studentId: uuidSchema, programId: uuidSchema }))
    .min(1, 'Cochez au moins un étudiant.')
    .max(500, '500 diplômés au plus par confirmation.'),
});
export type GraduateConfirmInput = z.infer<typeof graduateConfirmSchema>;

/** Correction d'une fiche de diplômé : coordonnées et mention (le diplôme lui-même ne change pas). */
export const alumniRecordUpdateSchema = z.object({
  email: optionalEmail,
  phone: optional(40),
  mention: optional(60),
});
export type AlumniRecordUpdateInput = z.infer<typeof alumniRecordUpdateSchema>;

export const alumniRecordListQuerySchema = listQuerySchema.extend({
  programId: uuidSchema.optional(),
  year: z.coerce.number().int().min(1950).max(2200).optional(),
  source: z.enum(ALUMNI_SOURCES).optional(),
});
export type AlumniRecordListQuery = z.infer<typeof alumniRecordListQuerySchema>;

/** Colonnes du fichier d'import des anciens d'avant EDUCORE, dans l'ordre. */
export const ALUMNI_IMPORT_COLUMNS = [
  { key: 'lastName', header: 'Nom', required: true },
  { key: 'firstName', header: 'Prénom(s)', required: true },
  { key: 'program', header: 'Formation (code ou intitulé)', required: true },
  { key: 'graduationYear', header: 'Année du diplôme', required: true },
  { key: 'mention', header: 'Mention', required: false },
  { key: 'matricule', header: 'Matricule', required: false },
  { key: 'email', header: 'E-mail', required: false },
  { key: 'phone', header: 'Téléphone', required: false },
] as const;

/** Une ligne d'import, après lecture du fichier. */
export const alumniImportRowSchema = z.object({
  lastName: text(100),
  firstName: text(100),
  program: text(200),
  graduationYear: z.coerce
    .number({ error: 'Année invalide.' })
    .int('Année invalide.')
    .min(1950, 'Année invalide.')
    .max(2200, 'Année invalide.'),
  mention: optional(60),
  matricule: optional(40),
  email: optionalEmail,
  phone: optional(40),
});

export interface AlumniImportResult {
  created: number;
  duplicates: number;
  errors: Array<{ line: number; message: string }>;
}

export interface GraduationCandidateDto {
  studentId: string;
  programId: string;
  programName: string;
  matricule: string;
  firstName: string;
  lastName: string;
  graduationYear: number;
  mention: string | null;
  /** `deliberation` : admis au dernier niveau ; `manual` : passé « diplômé » à la main dans son dossier. */
  source: 'deliberation' | 'manual';
  /** Le dossier ne peut pas passer « diplômé » (suspendu, exclu…) : à régulariser d'abord. */
  blocked: boolean;
  studentStatus: string;
}

export interface AlumniRecordDto {
  id: string;
  studentId: string | null;
  firstName: string;
  lastName: string;
  matricule: string | null;
  email: string | null;
  phone: string | null;
  programId: string | null;
  programName: string;
  graduationYear: number;
  mention: string | null;
  source: AlumniSourceKey;
  /** A un compte EDUCORE : peut remplir son profil dans l'espace anciens. */
  hasAccount: boolean;
  /** A donné son consentement au profil professionnel. */
  hasProfile: boolean;
  createdAt: string;
}

export interface GraduateConfirmResult {
  graduated: number;
  skipped: Array<{ studentId: string; reason: string }>;
}

// ─── Profil professionnel (déclaratif et volontaire) ───

export const alumniProfileSchema = z
  .object({
    /** Doit être coché pour enregistrer quoi que ce soit (loi 2008-12). */
    consent: z.literal(true, {
      error: 'Cochez la case de consentement pour enregistrer votre profil.',
    }),
    situation: z.enum(ALUMNI_SITUATIONS, { error: 'Choisissez votre situation.' }),
    employer: optional(150),
    jobTitle: optional(150),
    sector: optional(100),
    city: optional(100),
    country: optional(100),
    linkedinUrl: optionalUrl,
    bio: optional(1000),
    directoryOptIn: z.boolean().default(false),
    offersOptIn: z.boolean().default(false),
  })
  .refine((v) => !['employed', 'self_employed'].includes(v.situation) || !!v.employer, {
    path: ['employer'],
    message: 'Indiquez votre employeur ou votre activité.',
  });
export type AlumniProfileInput = z.infer<typeof alumniProfileSchema>;

export interface AlumniProfileDto {
  consentedAt: string | null;
  situation: AlumniSituationKey | null;
  employer: string | null;
  jobTitle: string | null;
  sector: string | null;
  city: string | null;
  country: string | null;
  linkedinUrl: string | null;
  bio: string | null;
  directoryOptIn: boolean;
  offersOptIn: boolean;
  updatedAt: string | null;
}

/** Espace anciens du compte connecté : ses diplômes et son profil. */
export interface MyAlumniDto {
  records: Array<Pick<AlumniRecordDto, 'id' | 'programName' | 'graduationYear' | 'mention'>>;
  profile: AlumniProfileDto;
}

export const alumniDirectoryQuerySchema = listQuerySchema.extend({
  programId: uuidSchema.optional(),
  year: z.coerce.number().int().min(1950).max(2200).optional(),
  situation: z.enum(ALUMNI_SITUATIONS).optional(),
});
export type AlumniDirectoryQuery = z.infer<typeof alumniDirectoryQuerySchema>;

/** Entrée de l'annuaire : seulement les anciens qui y ont consenti. */
export interface AlumniDirectoryEntryDto {
  id: string;
  firstName: string;
  lastName: string;
  diplomas: Array<{ programName: string; graduationYear: number }>;
  situation: AlumniSituationKey | null;
  employer: string | null;
  jobTitle: string | null;
  sector: string | null;
  city: string | null;
  country: string | null;
  linkedinUrl: string | null;
  bio: string | null;
}

// ─── Offres ───

export const alumniOfferSchema = z.object({
  kind: z.enum(ALUMNI_OFFER_KINDS, { error: 'Type d’offre inconnu.' }),
  title: text(150),
  organization: text(150),
  location: optional(120),
  description: text(5000),
  programId: uuidSchema.nullable().optional(),
  contactEmail: optionalEmail,
  applyUrl: optionalUrl,
  closesOn: isoDateSchema.nullable().optional(),
});
export type AlumniOfferInput = z.infer<typeof alumniOfferSchema>;

export const alumniOfferListQuerySchema = listQuerySchema.extend({
  status: z.enum(ALUMNI_OFFER_STATUSES).optional(),
  kind: z.enum(ALUMNI_OFFER_KINDS).optional(),
});
export type AlumniOfferListQuery = z.infer<typeof alumniOfferListQuerySchema>;

export interface AlumniOfferDto {
  id: string;
  kind: AlumniOfferKindKey;
  status: AlumniOfferStatusKey;
  title: string;
  organization: string;
  location: string | null;
  description: string;
  programId: string | null;
  programName: string | null;
  contactEmail: string | null;
  applyUrl: string | null;
  closesOn: string | null;
  publishedAt: string | null;
  createdAt: string;
}

// ─── Statistiques d'insertion (agrégées) ───

export interface AlumniStatsRowDto {
  programId: string | null;
  programName: string;
  graduationYear: number;
  graduates: number;
  /** Anciens qui ont rempli leur profil (consentement). */
  respondents: number;
  /** Moins de réponses que le seuil : répartition et taux masqués. */
  masked: boolean;
  situations: Record<AlumniSituationKey, number> | null;
  /** Part des répondants en poste ou à leur compte, en pourcentage entier. */
  insertionRate: number | null;
}

export interface AlumniStatsDto {
  minResponses: number;
  totals: AlumniStatsRowDto;
  rows: AlumniStatsRowDto[];
}

export interface AlumniOverviewDto {
  graduates: number;
  pending: number;
  respondents: number;
  inDirectory: number;
  publishedOffers: number;
  programs: Array<{ id: string; name: string }>;
  years: number[];
}
