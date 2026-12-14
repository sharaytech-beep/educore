import { z } from 'zod';
import type { AcademicYearDto } from './institution';
import { isoDateSchema, uuidSchema } from './institution';

/**
 * Module 18 : reporting et statistiques (PRD module 19 et §5). Chaque indicateur est déclaré par le module qui
 * possède les données (code, libellé, catégorie, permission, filtres acceptés) et calculé côté serveur.
 */

export const REPORT_CATEGORIES = ['admin', 'academic', 'finance'] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const REPORT_CATEGORY_LABELS: Record<ReportCategory, string> = {
  admin: 'Administratif',
  academic: 'Pédagogique',
  finance: 'Financier',
};

/** Filtres communs des rapports. Un indicateur déclare ceux qu'il sait appliquer. */
export const REPORT_FILTER_KEYS = [
  'academicYearId',
  'campusId',
  'programId',
  'levelId',
  'period',
] as const;
export type ReportFilterKey = (typeof REPORT_FILTER_KEYS)[number];

export const REPORT_FILTER_LABELS: Record<ReportFilterKey, string> = {
  academicYearId: 'année',
  campusId: 'campus',
  programId: 'formation',
  levelId: 'niveau',
  period: 'période',
};

const reportFilterShape = {
  academicYearId: uuidSchema.optional(),
  campusId: uuidSchema.optional(),
  programId: uuidSchema.optional(),
  levelId: uuidSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
};

function checkPeriod(v: { from?: string; to?: string }, ctx: z.RefinementCtx) {
  if (v.from && v.to && v.from > v.to) {
    ctx.addIssue({
      code: 'custom',
      path: ['to'],
      message: 'La date de fin doit suivre la date de début.',
    });
  }
}

const refresh = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1')
  .optional();

export const reportFiltersSchema = z.object(reportFilterShape).superRefine(checkPeriod);
export type ReportFilters = z.infer<typeof reportFiltersSchema>;

export const reportQuerySchema = z
  .object({ ...reportFilterShape, refresh })
  .superRefine(checkPeriod);
export type ReportQuery = z.infer<typeof reportQuerySchema>;

export const REPORT_EXPORT_FORMATS = ['xlsx', 'pdf'] as const;
export type ReportExportFormat = (typeof REPORT_EXPORT_FORMATS)[number];

/** Comparatif annuel : de 2 à 6 années, filtres communs hors année. */
export const compareQuerySchema = z
  .object({
    ...reportFilterShape,
    category: z.enum(REPORT_CATEGORIES, { error: 'Catégorie inconnue.' }),
    years: z
      .string({ error: 'Choisissez les années à comparer.' })
      .transform((v) => [
        ...new Set(
          v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      ])
      .pipe(
        z
          .array(uuidSchema)
          .min(2, 'Choisissez au moins deux années.')
          .max(6, 'Six années au plus.'),
      ),
    refresh,
  })
  .superRefine(checkPeriod);
export type CompareQuery = z.infer<typeof compareQuerySchema>;

// ─── Résultats des indicateurs ─────────────────────────────────────────────────

/** count : nombre ; fcfa : montant entier ; percent : pourcentage (une décimale) ; average : moyenne (sur 20). */
export type IndicatorUnit = 'count' | 'fcfa' | 'percent' | 'average';
export type IndicatorKind = 'metric' | 'breakdown' | 'series' | 'table' | 'list';
export type IndicatorChart = 'bar' | 'donut' | 'line' | 'area';

export interface IndicatorTableColumn {
  key: string;
  label: string;
  unit?: IndicatorUnit | 'text';
}

export interface IndicatorListItem {
  id: string;
  title: string;
  subtitle: string | null;
  /** Date ou instant ISO. */
  at: string | null;
  href: string | null;
  /** Montant FCFA éventuel (paiements). */
  amount?: number | null;
}

export type IndicatorResult =
  | { kind: 'metric'; value: number | null; hint: string | null }
  | { kind: 'breakdown'; rows: Array<{ key: string; label: string; value: number }> }
  | { kind: 'series'; points: Array<{ period: string; label: string; value: number }> }
  | {
      kind: 'table';
      columns: IndicatorTableColumn[];
      rows: Array<Record<string, string | number | null>>;
    }
  | { kind: 'list'; items: IndicatorListItem[] };

/** Taille d'une carte du tableau de bord : indicateur chiffré, graphique, ou bloc pleine largeur. */
export type DashboardWidgetSize = 'kpi' | 'chart' | 'wide';

export interface IndicatorDefinitionDto {
  code: string;
  label: string;
  description: string;
  category: ReportCategory;
  /** Module qui fournit les données. */
  module: string;
  unit: IndicatorUnit;
  kind: IndicatorKind;
  chart: IndicatorChart | null;
  filters: ReportFilterKey[];
  /** Présent dans les rapports (les activités récentes ne vivent que sur le tableau de bord). */
  inReports: boolean;
  /** Comparable d'une année à l'autre (indicateur chiffré sensible à l'année). */
  comparable: boolean;
  dashboard: DashboardWidgetSize | null;
  href: string | null;
}

export interface IndicatorValueDto {
  code: string;
  label: string;
  description: string;
  unit: IndicatorUnit;
  chart: IndicatorChart | null;
  href: string | null;
  result: IndicatorResult;
  /** Même indicateur sur l'année précédente (indicateurs chiffrés), ou null s'il n'y a pas d'année précédente. */
  previous: { yearName: string; value: number | null } | null;
  /** Filtres demandés que cet indicateur ne sait pas appliquer. */
  ignoredFilters: ReportFilterKey[];
  computedAt: string;
}

export interface ReportScopeDto {
  academicYear: { id: string; name: string } | null;
  from: string;
  to: string;
  campus: string | null;
  program: string | null;
  level: string | null;
}

export interface ReportDto {
  category: ReportCategory;
  scope: ReportScopeDto;
  indicators: IndicatorValueDto[];
  computedAt: string;
}

export interface CompareDto {
  category: ReportCategory;
  years: Array<{ id: string; name: string }>;
  scope: Omit<ReportScopeDto, 'academicYear' | 'from' | 'to'>;
  rows: Array<{
    code: string;
    label: string;
    unit: IndicatorUnit;
    values: Array<number | null>;
  }>;
  computedAt: string;
}

// ─── Tableau de bord personnalisable (PRD §5) ──────────────────────────────────

export const DASHBOARD_MAX_WIDGETS = 40;

export const dashboardLayoutSchema = z.object({
  widgets: z
    .array(z.string().trim().min(1).max(80))
    .max(DASHBOARD_MAX_WIDGETS, `${DASHBOARD_MAX_WIDGETS} cartes au plus.`)
    .refine((v) => new Set(v).size === v.length, 'Une carte figure deux fois.'),
});
export type DashboardLayoutInput = z.infer<typeof dashboardLayoutSchema>;

/** mine : cartes choisies par l'utilisateur ; analysis : tous ses indicateurs, regroupés par domaine. */
export const DASHBOARD_VIEWS = ['mine', 'analysis'] as const;
export type DashboardView = (typeof DASHBOARD_VIEWS)[number];
export const dashboardQuerySchema = z.object({ refresh, view: z.enum(DASHBOARD_VIEWS).optional() });

export interface DashboardWidgetDto extends IndicatorValueDto {
  size: DashboardWidgetSize;
  category: ReportCategory;
  /** Module qui fournit les données (regroupement de la vue d'analyse). */
  module: string;
}

export interface DashboardDto {
  academicYear: AcademicYearDto | null;
  widgets: DashboardWidgetDto[];
  /** Cartes que l'utilisateur a le droit d'afficher, dans l'ordre par défaut. */
  available: Array<{
    code: string;
    label: string;
    description: string;
    category: ReportCategory;
    size: DashboardWidgetSize;
  }>;
  /** Vrai si l'utilisateur a choisi ses cartes (sinon : sélection par défaut de son rôle). */
  customized: boolean;
  /** L'utilisateur peut ouvrir les rapports détaillés. */
  canOpenReports: boolean;
}
