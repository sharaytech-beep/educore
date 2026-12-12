import type { PermissionCode } from '@educore/permissions';
import type {
  DashboardWidgetSize,
  IndicatorChart,
  IndicatorKind,
  IndicatorResult,
  IndicatorUnit,
  ReportCategory,
  ReportFilterKey,
} from '@educore/validation';
import { Prisma } from '@educore/database';

/**
 * Sélection résolue par le module reporting avant le calcul d'un indicateur (module 18) : année, période,
 * campus, formation, niveau. Les identifiants ont été vérifiés dans l'établissement courant.
 */
export interface IndicatorScope {
  institutionId: string;
  /** Année académique retenue (celle du filtre, sinon l'année de travail) ; null si l'établissement n'en a pas. */
  year: { id: string; name: string; startDate: string; endDate: string } | null;
  /** Période AAAA-MM-JJ incluse : celle du filtre, sinon les dates de l'année, sinon l'année civile. */
  from: string;
  to: string;
  /** Période choisie explicitement (filtre « du … au … ») ; null : toute l'année. */
  period: { from: string; to: string } | null;
  /** Aujourd'hui à Dakar (AAAA-MM-JJ). */
  today: string;
  campusId: string | null;
  programId: string | null;
  levelId: string | null;
}

/**
 * Indicateur déclaré par le module qui possède les données (CLAUDE.md §4 : le reporting n'importe aucun
 * repository). Le calcul est fait en SQL agrégé par ce module ; il peut joindre en lecture les tables de la
 * structure (formations, niveaux, classes, campus, matières) pour les filtres et les libellés (D-79).
 */
export interface IndicatorDefinition {
  code: string;
  label: string;
  description: string;
  category: ReportCategory;
  /** Code du module source (packages/shared/modules) : l'indicateur disparaît si ce module est désactivé. */
  module: string;
  permission: PermissionCode;
  unit: IndicatorUnit;
  kind: IndicatorKind;
  chart?: IndicatorChart;
  /** Filtres que le calcul applique ; les autres sont signalés comme ignorés. */
  filters: readonly ReportFilterKey[];
  /** Absent des rapports (activités récentes, compteurs du tableau de bord). Défaut : présent. */
  inReports?: boolean;
  /** Carte du tableau de bord : taille, et rang dans la sélection par défaut (absent : à ajouter soi-même). */
  dashboard?: { size: DashboardWidgetSize; defaultRank?: number };
  href?: string;
  compute(scope: IndicatorScope): Promise<IndicatorResult>;
}

// ─── Fragments SQL communs ─────────────────────────────────────────────────────

/** Taux en pourcentage à une décimale ; null si le dénominateur est nul. */
export function rate(part: number | bigint, total: number | bigint): number | null {
  const t = Number(total);
  if (!t) return null;
  return Math.round((Number(part) * 1000) / t) / 10;
}

/**
 * Filtres structurels d'une inscription (alias `e`, classe jointe en `c` éventuellement absente) : formation,
 * niveau, et campus de l'inscription ou, à défaut, de sa classe.
 */
export function enrollmentFilters(scope: IndicatorScope, e = 'e', c = 'c'): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (scope.programId)
    parts.push(Prisma.sql`${Prisma.raw(e)}.program_id = ${scope.programId}::uuid`);
  if (scope.levelId) parts.push(Prisma.sql`${Prisma.raw(e)}.level_id = ${scope.levelId}::uuid`);
  if (scope.campusId)
    parts.push(
      Prisma.sql`COALESCE(${Prisma.raw(e)}.campus_id, ${Prisma.raw(c)}.campus_id) = ${scope.campusId}::uuid`,
    );
  return parts.length ? Prisma.sql`AND ${Prisma.join(parts, ' AND ')}` : Prisma.empty;
}

/** Filtres structurels d'une classe (alias `c`) : formation, niveau, campus. */
export function classFilters(scope: IndicatorScope, c = 'c'): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (scope.programId)
    parts.push(Prisma.sql`${Prisma.raw(c)}.program_id = ${scope.programId}::uuid`);
  if (scope.levelId) parts.push(Prisma.sql`${Prisma.raw(c)}.level_id = ${scope.levelId}::uuid`);
  if (scope.campusId) parts.push(Prisma.sql`${Prisma.raw(c)}.campus_id = ${scope.campusId}::uuid`);
  return parts.length ? Prisma.sql`AND ${Prisma.join(parts, ' AND ')}` : Prisma.empty;
}

/** Libellé court d'un mois « 2026-10 » → « oct. 2026 ». */
export function monthLabel(period: string): string {
  const [y, m] = period.split('-');
  const label = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(Number(y), Number(m) - 1, 1)),
  );
  return `${label} ${y}`;
}

/** Mois AAAA-MM couverts par une période, dans l'ordre (pour des séries sans trou). */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const end = to.slice(0, 7);
  for (let guard = 0; guard < 240; guard++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    out.push(key);
    if (key >= end) break;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** Série mensuelle complète à partir de lignes { period: 'AAAA-MM', value }. */
export function monthlySeries(
  from: string,
  to: string,
  rows: Array<{ period: string; value: number }>,
): Extract<IndicatorResult, { kind: 'series' }> {
  const values = new Map(rows.map((r) => [r.period, r.value]));
  return {
    kind: 'series',
    points: monthsBetween(from, to).map((p) => ({
      period: p,
      label: monthLabel(p),
      value: values.get(p) ?? 0,
    })),
  };
}

/**
 * Calcul partagé par plusieurs indicateurs d'un même module (une requête pour cinq chiffres) : mémorisé pour
 * la durée d'un calcul, la portée étant le même objet pour tous les indicateurs d'un rapport.
 */
export function perScope<T>(fn: (scope: IndicatorScope) => Promise<T>) {
  const memo = new WeakMap<IndicatorScope, Promise<T>>();
  return (scope: IndicatorScope): Promise<T> => {
    let pending = memo.get(scope);
    if (!pending) {
      pending = fn(scope);
      memo.set(scope, pending);
    }
    return pending;
  };
}
