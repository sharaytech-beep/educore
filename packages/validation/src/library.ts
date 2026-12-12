import { z } from 'zod';
import { uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

/** Module 22 (première partie) : bibliothèque numérique. */

export const LIBRARY_FILE_MAX_BYTES = 50 * 1024 * 1024;
export const LIBRARY_COVER_MAX_BYTES = 2 * 1024 * 1024;

export const LIBRARY_KINDS = ['file', 'video', 'link'] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];
export const LIBRARY_KIND_LABELS: Record<LibraryKind, string> = {
  file: 'Document',
  video: 'Vidéo',
  link: 'Lien externe',
};

/**
 * Catégories proposées (celles de la bibliothèque numérique du site d'IUP-Santé) ; le bibliothécaire peut en saisir
 * d'autres, qui s'ajoutent à la liste.
 */
export const LIBRARY_CATEGORIES = [
  'Anatomie & Physiologie',
  'Biochimie clinique',
  'Biologie cellulaire & moléculaire',
  'Éthique & déontologie professionnelle',
  'Hématologie',
  'Hygiène, sécurité et prévention des infections',
  'Microbiologie & Immunologie',
] as const;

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

/** Formations autorisées : tableau, ou liste séparée par des virgules (envoi de fichier en multipart). */
const programIdsSchema = z.preprocess(
  (v) =>
    typeof v === 'string'
      ? v
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : (v ?? []),
  z.array(uuidSchema).max(50),
);

const urlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (v) => /^https:\/\/[^\s]+$/i.test(v),
    'Adresse web invalide (elle commence par https://).',
  );

export const libraryResourceSchema = z
  .object({
    title: required(200),
    author: optionalText(200),
    category: required(80),
    description: optionalText(2000),
    kind: z.enum(LIBRARY_KINDS),
    /** Vidéo ou lien : adresse https. Document : fichier envoyé avec le formulaire. */
    url: z
      .union([urlSchema, z.literal('')])
      .transform((v) => (v === '' ? null : v))
      .nullish(),
    programIds: programIdsSchema,
  })
  .refine((v) => v.kind === 'file' || !!v.url, {
    path: ['url'],
    message: 'Indiquez l’adresse de la vidéo ou du lien.',
  });
export type LibraryResourceInput = z.infer<typeof libraryResourceSchema>;

export const libraryListQuerySchema = listQuerySchema.extend({
  category: z.string().trim().max(80).optional(),
  kind: z.enum(LIBRARY_KINDS).optional(),
  programId: uuidSchema.optional(),
});
export type LibraryListQuery = z.infer<typeof libraryListQuerySchema>;

export interface LibraryResourceDto {
  id: string;
  title: string;
  author: string | null;
  category: string;
  description: string | null;
  kind: LibraryKind;
  fileName: string | null;
  /** Vidéo ou lien externe. */
  url: string | null;
  hasCover: boolean;
  programs: Array<{ id: string; name: string }>;
  createdAt: string;
  /** Le lecteur peut modifier ou retirer la ressource (direction, ou enseignant auteur). */
  canManage: boolean;
}

export interface LibraryOverviewDto {
  categories: Array<{ name: string; count: number }>;
  total: number;
  /** Le lecteur peut ajouter des ressources (library.catalog.manage). */
  canManage: boolean;
}
