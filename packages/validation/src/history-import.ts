import { z } from 'zod';
import { uuidSchema } from './institution';

/**
 * Import d'une promotion (historique des notes) depuis l'Excel de l'établissement (docs/modules/24-import-promotions.md).
 * Le fichier n'est jamais lu « en dur » : la correspondance des colonnes est décrite ici et réglée à l'écran.
 */

/** Rôle d'une colonne d'un bloc d'UE (dans l'ordre du bloc). */
export const HISTORY_UNIT_ROLES = [
  'ignore',
  'subjectsAverage',
  'unitExam',
  'retake',
  'mark',
  'credits',
  'decision',
] as const;
export type HistoryUnitRole = (typeof HISTORY_UNIT_ROLES)[number];

export const HISTORY_UNIT_ROLE_LABELS: Record<HistoryUnitRole, string> = {
  ignore: 'Ignorée (calcul intermédiaire)',
  subjectsAverage: 'Moyenne des EC (contrôle, sert à retrouver leurs poids)',
  unitExam: 'Examen de l’UE',
  retake: 'Rattrapage de l’UE',
  mark: 'Note de l’UE (contrôle)',
  credits: 'Crédits acquis (contrôle)',
  decision: 'Décision de l’UE (contrôle)',
};

/** Rôle d'une colonne de fin de ligne (résultats du semestre et de l'année). */
export const HISTORY_TRAILER_ROLES = [
  'ignore',
  'average',
  'credits',
  'decision',
  'yearAverage',
  'yearCredits',
  'yearDecision',
] as const;
export type HistoryTrailerRole = (typeof HISTORY_TRAILER_ROLES)[number];

export const HISTORY_TRAILER_ROLE_LABELS: Record<HistoryTrailerRole, string> = {
  ignore: 'Ignorée',
  average: 'Moyenne du semestre',
  credits: 'Crédits du semestre',
  decision: 'Décision du semestre',
  yearAverage: 'Moyenne annuelle',
  yearCredits: 'Crédits de l’année',
  yearDecision: 'Décision de l’année',
};

const header = z.string().trim().min(1, 'Indiquez l’en-tête de la colonne.').max(100);

export const historyImportMappingSchema = z.object({
  /** Ligne des en-têtes (1 en général). */
  headerRow: z.number().int().min(1).max(20),
  identity: z.object({
    matricule: header,
    lastName: header,
    firstName: header,
    /** Ligne d'identité (« Prénom NOM, né le … à … ») : facultative, lue pour la date et le lieu de naissance. */
    identityLine: header.nullable(),
  }),
  /** Onglets de semestres : année du cursus (1 = L1) et semestre dans l'année. */
  semesters: z
    .array(
      z.object({
        sheet: z.string().min(1).max(100),
        year: z.number().int().min(1).max(8),
        semester: z.number().int().min(1).max(3),
      }),
    )
    .min(1, 'Choisissez au moins un onglet de semestre.')
    .max(24),
  /**
   * Bloc d'UE : les colonnes des EC (codes des matières) précèdent le bloc ; le bloc commence à la première colonne
   * dont l'en-tête commence par `startsWith`, et ses colonnes ont les rôles `roles`, dans l'ordre. Le code de l'UE
   * est lu dans l'en-tête de la colonne « note » selon `unitCodePattern` (ex. `UE{ue}M`).
   */
  block: z.object({
    startsWith: header,
    roles: z.array(z.enum(HISTORY_UNIT_ROLES)).min(1).max(20),
    unitCodePattern: z
      .string()
      .trim()
      .max(60)
      .refine((v) => v.includes('{ue}'), 'Le motif doit contenir {ue}.'),
  }),
  /** Fin de ligne : commence à la première colonne dont l'en-tête commence par `startsWith`. */
  trailer: z.object({
    startsWith: header,
    roles: z.array(z.enum(HISTORY_TRAILER_ROLES)).max(20),
  }),
  /** Texte d'une note absente (compte 0). */
  absentText: z.string().max(10),
  /**
   * La colonne de rattrapage n'indique que la présence d'un rattrapage : la note retenue est lue dans la note de l'UE
   * (cas d'IUP-Santé, où la colonne affiche le plafond).
   */
  retakeFromMark: z.boolean(),
});
export type HistoryImportMapping = z.infer<typeof historyImportMappingSchema>;

/** Corps multipart : `mapping` (JSON, facultatif : détecté sinon) et règle de calcul pour le recalcul. */
export const historyImportAnalyzeSchema = z.object({
  mapping: z
    .string()
    .max(20_000)
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Correspondance illisible.' });
        return z.NEVER;
      }
    })
    .pipe(historyImportMappingSchema.nullable()),
  gradingRuleId: uuidSchema.optional(),
});
export type HistoryImportAnalyzeInput = z.infer<typeof historyImportAnalyzeSchema>;

export interface HistorySheetDto {
  name: string;
  rows: number;
  headers: string[];
}

export interface HistorySubjectDto {
  code: string;
  /** Poids déduit des notes (crédits de l'EC en général). */
  coefficient: number;
}

export interface HistoryUnitDto {
  code: string;
  /** Crédits de l'UE (plus grande valeur de la colonne des crédits). */
  credits: number;
  /** Coefficient de l'UE dans la moyenne du semestre, déduit des notes. */
  coefficient: number;
  subjects: HistorySubjectDto[];
}

export interface HistorySemesterDto {
  sheet: string;
  year: number;
  semester: number;
  students: number;
  units: HistoryUnitDto[];
  /** Écart moyen entre la moyenne déduite et la colonne de contrôle (0 = coefficients exacts). */
  fitError: number | null;
}

export interface HistoryStudentDto {
  matricule: string;
  lastName: string;
  firstName: string;
  identityLine: string | null;
  /** Onglets où l'étudiant apparaît. */
  sheets: string[];
}

export interface HistoryAnomalyDto {
  sheet: string;
  row: number;
  matricule: string;
  column: string;
  value: string;
  message: string;
}

export interface HistoryDifferenceDto {
  sheet: string;
  row: number;
  matricule: string;
  /** Ce qui est comparé : code d'UE, « Moyenne du semestre », « Moyenne annuelle »… */
  item: string;
  file: string;
  educore: string;
}

export interface HistoryCounterDto {
  checked: number;
  equal: number;
}

export interface HistoryComparisonDto {
  ruleName: string;
  units: HistoryCounterDto;
  semesters: HistoryCounterDto;
  decisions: HistoryCounterDto;
  years: HistoryCounterDto;
  differences: HistoryDifferenceDto[];
}

export interface HistoryAnalysisDto {
  sheets: HistorySheetDto[];
  /** Correspondance utilisée (détectée si elle n'a pas été fournie). */
  mapping: HistoryImportMapping | null;
  semesters: HistorySemesterDto[];
  students: HistoryStudentDto[];
  anomalies: HistoryAnomalyDto[];
  comparison: HistoryComparisonDto | null;
}

// ─── Enregistrement ───

/** Étapes de l'enregistrement, pour chaque année du cursus, dans l'ordre. */
export const HISTORY_IMPORT_PHASES = [
  'structure',
  'students',
  'grades',
  'deliberations',
  'complete',
] as const;
export type HistoryImportPhase = (typeof HISTORY_IMPORT_PHASES)[number];

export const HISTORY_IMPORT_PHASE_LABELS: Record<HistoryImportPhase, string> = {
  structure: 'Classe et maquette',
  students: 'Étudiants et inscriptions',
  grades: 'Notes',
  deliberations: 'Délibérations',
  complete: 'Clôture de l’année',
};

export const historyImportSetupSchema = z.object({
  programId: uuidSchema,
  /** Règle choisie pour l'analyse : elle doit être celle qui s'applique à la formation chaque année. */
  gradingRuleId: uuidSchema,
  /** Président du jury, inscrit sur les délibérations importées. */
  juryPresident: z.string().trim().min(1, 'Indiquez le président du jury.').max(150),
  years: z
    .array(
      z.object({
        year: z.number().int().min(1).max(8),
        academicYearId: uuidSchema,
        levelId: uuidSchema,
        classCode: z.string().trim().min(1, 'Code de la classe obligatoire.').max(20),
        className: z.string().trim().min(1, 'Nom de la classe obligatoire.').max(150),
      }),
    )
    .min(1)
    .max(8),
});
export type HistoryImportSetup = z.infer<typeof historyImportSetupSchema>;

const jsonField = <T extends z.ZodType>(schema: T, label: string) =>
  z
    .string()
    .max(20_000)
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: 'custom', message: `${label} illisible.` });
        return z.NEVER;
      }
    })
    .pipe(schema);

/** Corps multipart d'une étape : fichier, correspondance, réglages, année du cursus et étape. */
export const historyImportRunSchema = z.object({
  mapping: jsonField(historyImportMappingSchema, 'Correspondance'),
  setup: jsonField(historyImportSetupSchema, 'Réglages'),
  year: z.coerce.number().int().min(1).max(8),
  phase: z.enum(HISTORY_IMPORT_PHASES),
});
export type HistoryImportRunInput = z.infer<typeof historyImportRunSchema>;

export interface HistoryImportStepDto {
  year: number;
  phase: HistoryImportPhase;
  /** Résumé en français (« 153 étudiants inscrits, 12 dossiers créés »). */
  summary: string;
  /** Points à vérifier (étudiants ignorés, décisions en attente…). */
  warnings: string[];
  /** L'étape n'a pas pu aller au bout (ex. décisions en attente) : l'import s'arrête là. */
  blocked: boolean;
}
