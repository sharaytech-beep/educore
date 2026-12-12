import { describe, expect, it } from 'vitest';
import type { IndicatorScope } from '../../../core/workspace/indicators';
import { monthsBetween, monthlySeries, rate } from '../../../core/workspace/indicators';
import {
  cacheKey,
  ignoredFilters,
  layoutWidgets,
  previousYear,
  scopeForYear,
  shiftYears,
} from '../reporting.rules';

const y = (id: string, start: string, end: string) => ({
  id,
  name: id,
  startDate: start,
  endDate: end,
});
const Y0 = y('y0', '2024-10-01', '2025-07-31');
const Y1 = y('y1', '2025-10-01', '2026-07-31');
const Y2 = y('y2', '2026-10-01', '2027-07-31');
const scope: IndicatorScope = {
  institutionId: 'i',
  year: Y1,
  from: Y1.startDate,
  to: Y1.endDate,
  period: null,
  today: '2026-12-12',
  campusId: null,
  programId: null,
  levelId: null,
};

describe('règles du reporting', () => {
  it('trouve l’année précédente par date de début', () => {
    expect(previousYear([Y2, Y0, Y1], Y1)).toBe(Y0);
    expect(previousYear([Y1, Y2], Y1)).toBeNull();
  });

  it('décale une période d’une année, 29 février compris', () => {
    expect(shiftYears('2025-11-15', -1)).toBe('2024-11-15');
    expect(shiftYears('2024-02-29', 1)).toBe('2025-02-28');
    expect(shiftYears('2023-02-28', 1)).toBe('2024-02-28');
  });

  it('reporte la portée sur une autre année (dates de l’année ou période décalée)', () => {
    expect(scopeForYear(scope, Y0)).toMatchObject({
      year: Y0,
      from: Y0.startDate,
      to: Y0.endDate,
      period: null,
    });
    const p = scopeForYear({ ...scope, period: { from: '2025-11-01', to: '2025-11-30' } }, Y0);
    expect(p.period).toEqual({ from: '2024-11-01', to: '2024-11-30' });
    expect(p.from).toBe('2024-11-01');
  });

  it('signale les filtres demandés qu’un indicateur ignore', () => {
    expect(
      ignoredFilters(
        { filters: ['academicYearId', 'programId'] },
        { campusId: 'c', programId: 'p', from: '2025-01-01' },
      ),
    ).toEqual(['campusId', 'period']);
    expect(ignoredFilters({ filters: [] }, {})).toEqual([]);
  });

  it('change la clé de cache avec la sélection et la date du jour', () => {
    const k = cacheKey('students.enrolled', scope);
    expect(k).toMatch(/^students\.enrolled:/);
    expect(cacheKey('students.enrolled', { ...scope })).toBe(k);
    expect(cacheKey('students.enrolled', { ...scope, programId: 'p' })).not.toBe(k);
    expect(cacheKey('students.enrolled', { ...scope, today: '2026-12-13' })).not.toBe(k);
  });

  it('garde les cartes choisies encore autorisées, sinon la sélection par défaut', () => {
    const available = [{ code: 'b', defaultRank: 2 }, { code: 'a', defaultRank: 1 }, { code: 'c' }];
    expect(layoutWidgets(null, available)).toEqual({ codes: ['a', 'b'], customized: false });
    expect(layoutWidgets(['c', 'x', 'a'], available)).toEqual({
      codes: ['c', 'a'],
      customized: true,
    });
    expect(layoutWidgets([], available)).toEqual({ codes: [], customized: true });
  });

  it('calcule taux et séries mensuelles sans trou', () => {
    expect(rate(1, 3)).toBe(33.3);
    expect(rate(5, 0)).toBeNull();
    expect(monthsBetween('2025-11-15', '2026-02-01')).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
    expect(
      monthlySeries('2025-11-01', '2026-01-31', [{ period: '2025-12', value: 4 }]).points.map(
        (p) => p.value,
      ),
    ).toEqual([0, 4, 0]);
  });
});
