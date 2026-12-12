import { createHash } from 'node:crypto';
import type { ReportFilterKey, ReportFilters } from '@educore/validation';
import type { IndicatorDefinition, IndicatorScope } from '../../core/workspace/indicators';

export interface YearRow {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

/** Année précédente : celle qui commence juste avant l'année donnée. */
export function previousYear(years: readonly YearRow[], current: YearRow): YearRow | null {
  return (
    [...years]
      .filter((y) => y.startDate < current.startDate)
      .sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null
  );
}

/** Décale une date AAAA-MM-JJ d'un nombre d'années (29 février → 28 février). */
export function shiftYears(iso: string, years: number): string {
  const y = Number(iso.slice(0, 4)) + years;
  const md = iso.slice(5);
  if (md === '02-29') {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return `${y}-${leap ? '02-29' : '02-28'}`;
  }
  return `${y}-${md}`;
}

/**
 * Portée d'une autre année avec les mêmes filtres : dates de cette année, ou période choisie décalée du même
 * nombre d'années (comparatifs et « année précédente »).
 */
export function scopeForYear(scope: IndicatorScope, year: YearRow): IndicatorScope {
  if (!scope.year) return { ...scope, year };
  const offset = Number(year.startDate.slice(0, 4)) - Number(scope.year.startDate.slice(0, 4));
  const period = scope.period
    ? { from: shiftYears(scope.period.from, offset), to: shiftYears(scope.period.to, offset) }
    : null;
  return {
    ...scope,
    year,
    period,
    from: period?.from ?? year.startDate,
    to: period?.to ?? year.endDate,
  };
}

/** Filtres demandés explicitement qu'un indicateur ne sait pas appliquer. */
export function ignoredFilters(
  indicator: Pick<IndicatorDefinition, 'filters'>,
  filters: ReportFilters,
): ReportFilterKey[] {
  const asked: ReportFilterKey[] = [];
  if (filters.academicYearId) asked.push('academicYearId');
  if (filters.campusId) asked.push('campusId');
  if (filters.programId) asked.push('programId');
  if (filters.levelId) asked.push('levelId');
  if (filters.from || filters.to) asked.push('period');
  return asked.filter((k) => !indicator.filters.includes(k));
}

/** Clé de cache : indicateur + tout ce qui peut changer son résultat (dont la date du jour). */
export function cacheKey(code: string, scope: IndicatorScope): string {
  const parts = [
    scope.year?.id ?? '-',
    scope.from,
    scope.to,
    scope.period ? 'p' : '-',
    scope.campusId ?? '-',
    scope.programId ?? '-',
    scope.levelId ?? '-',
    scope.today,
  ].join('|');
  return `${code}:${createHash('sha1').update(parts).digest('hex').slice(0, 20)}`;
}

/**
 * Cartes retenues pour le tableau de bord : celles que l'utilisateur a choisies et a toujours le droit de voir
 * (dans son ordre), sinon la sélection par défaut de son rôle.
 */
export function layoutWidgets(
  saved: readonly string[] | null,
  available: readonly { code: string; defaultRank?: number }[],
): { codes: string[]; customized: boolean } {
  const allowed = new Set(available.map((a) => a.code));
  if (saved) return { codes: saved.filter((c) => allowed.has(c)), customized: true };
  return {
    codes: available
      .filter((a) => a.defaultRank !== undefined)
      .sort((a, b) => a.defaultRank! - b.defaultRank!)
      .map((a) => a.code),
    customized: false,
  };
}
