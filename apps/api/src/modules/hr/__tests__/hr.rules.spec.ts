import { describe, expect, it } from 'vitest';
import {
  currentContract,
  leaveBalance,
  monthBounds,
  workingDays,
  workingDaysInYear,
} from '../hr.rules';

const none = new Set<string>();

describe('jours ouvrés', () => {
  it('exclut samedis et dimanches', () => {
    // Du lundi 7 au dimanche 20 décembre 2026 : 10 jours ouvrés.
    expect(workingDays('2026-12-07', '2026-12-20', none).days).toBe(10);
    expect(workingDays('2026-12-12', '2026-12-13', none).days).toBe(0);
  });

  it('exclut les jours fériés et les signale', () => {
    const result = workingDays('2026-12-21', '2026-12-31', new Set(['2026-12-25']));
    expect(result.days).toBe(8);
    expect(result.holidays).toEqual(['2026-12-25']);
  });

  it('un seul jour ouvré', () => {
    expect(workingDays('2026-12-14', '2026-12-14', none).days).toBe(1);
  });

  it('coupe un congé à cheval sur deux années', () => {
    // Du lundi 28 décembre 2026 au vendredi 8 janvier 2027 ; 1er janvier férié.
    const holidays = new Set(['2027-01-01']);
    expect(workingDaysInYear('2026-12-28', '2027-01-08', 2026, holidays)).toBe(4);
    expect(workingDaysInYear('2026-12-28', '2027-01-08', 2027, holidays)).toBe(5);
    expect(workingDaysInYear('2026-12-28', '2027-01-08', 2028, holidays)).toBe(0);
  });
});

describe('solde de congés', () => {
  const requests = [
    { startDate: '2026-03-02', endDate: '2026-03-13', status: 'approved' }, // 10
    { startDate: '2026-08-03', endDate: '2026-08-07', status: 'pending' }, // 5
    { startDate: '2026-09-07', endDate: '2026-09-11', status: 'rejected' }, // ignoré
    { startDate: '2026-10-05', endDate: '2026-10-06', status: 'cancelled' }, // ignoré
  ];

  it('déduit les jours accordés et en attente du droit annuel', () => {
    expect(leaveBalance({ entitlement: 24, requests, year: 2026, holidays: none })).toEqual({
      taken: 10,
      pending: 5,
      remaining: 9,
    });
  });

  it('type non décompté : pas de reste', () => {
    expect(
      leaveBalance({ entitlement: null, requests, year: 2026, holidays: none }).remaining,
    ).toBeNull();
  });

  it('une autre année ne compte pas', () => {
    expect(leaveBalance({ entitlement: 24, requests, year: 2027, holidays: none }).remaining).toBe(
      24,
    );
  });
});

describe('contrat en cours et mois', () => {
  const contracts = [
    { id: 'a', startDate: '2024-01-01', endDate: '2024-12-31' },
    { id: 'b', startDate: '2025-01-01', endDate: null },
  ];

  it('trouve le contrat en vigueur à une date', () => {
    expect(currentContract(contracts, '2026-06-01')?.id).toBe('b');
    expect(currentContract(contracts, '2024-06-01')?.id).toBe('a');
    expect(currentContract(contracts, '2023-06-01')).toBeNull();
  });

  it('bornes d’un mois, y compris février bissextile', () => {
    expect(monthBounds('2026-12')).toEqual({ first: '2026-12-01', last: '2026-12-31' });
    expect(monthBounds('2028-02')).toEqual({ first: '2028-02-01', last: '2028-02-29' });
  });
});
