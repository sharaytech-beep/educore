import { describe, expect, it } from 'vitest';
import { cursusAverages, shortYears, type CursusPeriodResult } from '../deliberation-cursus';

const r = (p: Partial<CursusPeriodResult>): CursusPeriodResult => ({
  studentId: 's1',
  average: 10,
  levelId: 'L1',
  periodIndex: 1,
  academicYearName: '2022-2023',
  session: 'normal',
  ...p,
});

describe('moyenne de cursus', () => {
  it('fait la moyenne simple des semestres, un par niveau et période', () => {
    const out = cursusAverages([
      r({ average: 12 }),
      r({ periodIndex: 2, average: 14 }),
      r({ levelId: 'L2', academicYearName: '2023-2024', average: 16 }),
    ]);
    expect(out.get('s1')).toEqual({ average: 14, periods: 3 });
  });

  it("retient la session de rattrapage, et l'année la plus récente pour un semestre redoublé", () => {
    const out = cursusAverages([
      r({ average: 8 }),
      r({ average: 9.5, session: 'retake' }),
      r({ average: 11, academicYearName: '2023-2024' }),
      r({ studentId: 's2', average: 13, session: 'retake' }),
      r({ studentId: 's2', average: 7 }),
    ]);
    expect(out.get('s1')).toEqual({ average: 11, periods: 1 });
    expect(out.get('s2')).toEqual({ average: 13, periods: 1 });
  });

  it('ignore un semestre sans moyenne', () => {
    expect(cursusAverages([r({ average: null })]).get('s1')).toEqual({ average: null, periods: 0 });
  });

  it('abrège les années académiques', () => {
    expect(shortYears('2024-2025')).toBe('2425');
    expect(shortYears('Année courante')).toBe('');
  });
});
