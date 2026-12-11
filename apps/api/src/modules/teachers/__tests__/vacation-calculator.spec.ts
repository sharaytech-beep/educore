import { describe, expect, it } from 'vitest';
import {
  amountFor,
  computeVacation,
  hourVolume,
  overtimeHours,
  type CalcContract,
  type CalcHours,
} from '../vacation-calculator';

const Y = 'year-1';
const h = (
  id: string,
  date: string,
  minutes: number,
  extra: Partial<CalcHours> = {},
): CalcHours => ({
  id,
  date,
  minutes,
  academicYearId: Y,
  billed: false,
  inPeriod: true,
  ...extra,
});
const adjunct: CalcContract = {
  id: 'c-vac',
  type: 'adjunct',
  startDate: '2026-10-01',
  endDate: '2027-07-31',
  hourlyRate: 7_500,
  annualHours: null,
};

describe('calcul des vacations', () => {
  it('paie toutes les heures d’un vacataire : taux × heures, en FCFA entiers', () => {
    const r = computeVacation([h('a', '2026-11-03', 120), h('b', '2026-11-05', 90)], [adjunct]);
    expect(r.billableMinutes).toBe(210);
    expect(r.amount).toBe(26_250);
    expect(r.hoursIds).toEqual(['a', 'b']);
    expect(Number.isInteger(r.amount)).toBe(true);
  });

  it('arrondit au franc le plus proche', () => {
    expect(amountFor(7_333, 50)).toBe(6_111);
    expect(amountFor(10_000, 1)).toBe(167);
  });

  it('ignore les heures hors période ou déjà payées', () => {
    const r = computeVacation(
      [
        h('a', '2026-10-20', 60, { inPeriod: false }),
        h('b', '2026-11-03', 60, { billed: true }),
        h('c', '2026-11-04', 60),
      ],
      [adjunct],
    );
    expect(r.hoursIds).toEqual(['c']);
    expect(r.validatedMinutes).toBe(60);
  });

  it('ne paie un permanent qu’au-delà de son service annuel, toutes périodes confondues', () => {
    const permanent: CalcContract = {
      id: 'c-perm',
      type: 'permanent',
      startDate: '2026-01-01',
      endDate: null,
      hourlyRate: 10_000,
      annualHours: 3,
    };
    const r = computeVacation(
      [
        h('old', '2026-10-10', 120, { inPeriod: false }),
        h('a', '2026-11-03', 90),
        h('b', '2026-11-05', 60),
      ],
      [permanent],
    );
    // 2 h déjà faites hors période, service de 3 h : 1 h de « a » couvre le service, 30 min + 1 h payées.
    expect(r.billableMinutes).toBe(90);
    expect(r.amount).toBe(15_000);
    expect(r.hoursIds).toEqual(['a', 'b']);
    expect(r.warnings.join(' ')).toContain('service annuel');
  });

  it('signale les heures sans contrat ou sans taux et ne les rattache pas', () => {
    const noRate: CalcContract = {
      ...adjunct,
      id: 'c2',
      hourlyRate: null,
      startDate: '2027-01-01',
    };
    const r = computeVacation(
      [h('a', '2026-09-15', 60), h('b', '2027-01-10', 60)],
      [{ ...adjunct, startDate: '2026-10-01', endDate: '2026-12-31' }, noRate],
    );
    expect(r.amount).toBe(0);
    expect(r.hoursIds).toEqual([]);
    expect(r.warnings).toHaveLength(2);
  });

  it('applique le contrat en vigueur à la date de chaque heure (changement de taux)', () => {
    const before = { ...adjunct, id: 'old', endDate: '2026-11-30', hourlyRate: 6_000 };
    const after = { ...adjunct, id: 'new', startDate: '2026-12-01', hourlyRate: 8_000 };
    const r = computeVacation(
      [h('a', '2026-11-28', 60), h('b', '2026-12-02', 60)],
      [before, after],
    );
    expect(r.lines.map((l) => [l.contractId, l.amount])).toEqual([
      ['old', 6_000],
      ['new', 8_000],
    ]);
    expect(r.amount).toBe(14_000);
  });

  it('volumes horaires : prévu, fait, restant jamais négatif, heures complémentaires', () => {
    expect(hourVolume(30, 90, 60)).toEqual({ planned: 30, done: 1.5, pending: 1, remaining: 28.5 });
    expect(hourVolume(1, 120, 0).remaining).toBe(0);
    expect(overtimeHours(192, 200.5)).toBe(8.5);
    expect(overtimeHours(192, 100)).toBe(0);
    expect(overtimeHours(null, 300)).toBe(0);
  });
});
