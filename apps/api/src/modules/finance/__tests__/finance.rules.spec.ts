import { describe, expect, it } from 'vitest';
import {
  buildSchedule,
  displayStatus,
  needsApproval,
  percentAmount,
  reduceTail,
  scheduleState,
  settledStatus,
  splitByShares,
  structureScore,
} from '../finance.rules';

describe('splitByShares', () => {
  it('ne perd ni ne crée aucun franc (le reste va à la dernière part)', () => {
    const parts = splitByShares(1_000_001n, [5000, 3000, 2000]);
    expect(parts).toEqual([500_000n, 300_000n, 200_001n]);
    expect(parts.reduce((s, p) => s + p, 0n)).toBe(1_000_001n);
  });

  it('parts égales : montants égaux même quand 10 000 / n n’est pas entier', () => {
    expect(splitByShares(1_000_001n, [3334, 3333, 3333])).toEqual([333_333n, 333_333n, 333_335n]);
    const months = splitByShares(660_000n, [...Array(10).fill(909), 910]);
    expect(months).toEqual(Array(11).fill(60_000n));
  });

  it('montant entier unique', () => {
    expect(splitByShares(750_000n, [10_000])).toEqual([750_000n]);
  });
});

describe('buildSchedule', () => {
  const steps = [
    { label: 'T1', dueDate: '2026-10-15', share: 3334 },
    { label: 'T2', dueDate: '2027-01-15', share: 3333 },
    { label: 'T3', dueDate: '2027-04-15', share: 3333 },
  ];

  it('ajoute les frais non échelonnés à la première échéance', () => {
    const s = buildSchedule(
      [
        { amount: 25_000n, inInstallments: false },
        { amount: 100_000n, inInstallments: false },
        { amount: 900_000n, inInstallments: true },
      ],
      steps,
    );
    expect(s.map((x) => x.amount)).toEqual([425_000n, 300_000n, 300_000n]);
    expect(s.reduce((t, x) => t + x.amount, 0n)).toBe(1_025_000n);
  });

  it('supprime les échéances nulles', () => {
    const s = buildSchedule([{ amount: 50_000n, inInstallments: false }], steps);
    expect(s).toEqual([{ label: 'T1', dueDate: '2026-10-15', amount: 50_000n }]);
  });
});

describe('reduceTail', () => {
  it('allège les dernières échéances et supprime celles qui tombent à zéro', () => {
    const out = reduceTail([{ amount: 400n }, { amount: 300n }, { amount: 300n }], 450n);
    expect(out.map((i) => i.amount)).toEqual([400n, 150n]);
  });

  it('refuse une réduction supérieure au total', () => {
    expect(() => reduceTail([{ amount: 100n }], 101n)).toThrow(RangeError);
  });
});

describe('scheduleState', () => {
  const inst = [
    { amount: 400n, dueDate: '2026-10-01' },
    { amount: 300n, dueDate: '2026-12-01' },
    { amount: 300n, dueDate: '2027-02-01' },
  ];

  it('avoirs sur la fin, paiements sur le début, retard sur les échéances passées', () => {
    const s = scheduleState(inst, 500n, 350n, '2026-12-15');
    expect(s.map((x) => x.credited)).toEqual([0n, 50n, 300n]);
    expect(s.map((x) => x.paid)).toEqual([400n, 100n, 0n]);
    expect(s.map((x) => x.remaining)).toEqual([0n, 150n, 0n]);
    expect(s.map((x) => x.overdue)).toEqual([false, true, false]);
  });

  it('une échéance du jour n’est pas encore en retard', () => {
    expect(scheduleState(inst, 0n, 0n, '2026-10-01')[0]!.overdue).toBe(false);
  });
});

describe('statuts', () => {
  it('settledStatus', () => {
    expect(settledStatus(1000n, 0n, 0n)).toBe('issued');
    expect(settledStatus(1000n, 200n, 0n)).toBe('partially_paid');
    expect(settledStatus(1000n, 800n, 200n)).toBe('paid');
    expect(settledStatus(1000n, 0n, 1000n)).toBe('cancelled');
  });

  it('displayStatus : en retard seulement pour une facture ouverte', () => {
    const late = [{ credited: 0n, paid: 0n, remaining: 10n, overdue: true }];
    expect(displayStatus('issued', late)).toBe('overdue');
    expect(displayStatus('partially_paid', late)).toBe('overdue');
    expect(displayStatus('paid', late)).toBe('paid');
    expect(displayStatus('draft', late)).toBe('draft');
  });
});

describe('remises', () => {
  it('pourcentage arrondi au franc inférieur', () => {
    expect(percentAmount(900_000n, 1000)).toBe(90_000n);
    expect(percentAmount(333_333n, 3333)).toBe(111_099n);
  });

  it('seuil : validation à partir du seuil inclus', () => {
    expect(needsApproval(49_999n, 50_000n)).toBe(false);
    expect(needsApproval(50_000n, 50_000n)).toBe(true);
    expect(needsApproval(1n, 0n)).toBe(true);
  });
});

describe('structureScore', () => {
  const e = { programId: 'p', levelId: 'l', category: 'Étranger', type: 'first' };
  const base = { programId: null, levelId: null, studentCategory: null, enrollmentTypes: [] };

  it('écarte une grille qui ne correspond pas', () => {
    expect(structureScore({ ...base, programId: 'x' }, e)).toBeNull();
    expect(structureScore({ ...base, studentCategory: 'Standard' }, e)).toBeNull();
    expect(structureScore({ ...base, enrollmentTypes: ['re_enrollment'] }, e)).toBeNull();
  });

  it('préfère la grille la plus précise', () => {
    const generic = structureScore(base, e)!;
    const program = structureScore({ ...base, programId: 'p' }, e)!;
    const level = structureScore({ ...base, programId: 'p', levelId: 'l' }, e)!;
    const category = structureScore(
      { ...base, programId: 'p', levelId: 'l', studentCategory: 'étranger' },
      e,
    )!;
    expect(generic).toBeLessThan(program);
    expect(program).toBeLessThan(level);
    expect(level).toBeLessThan(category);
  });
});
