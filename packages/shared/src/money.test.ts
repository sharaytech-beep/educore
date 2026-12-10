import { describe, expect, it } from 'vitest';
import { formatFcfa, InvalidAmountError, sumFcfa, toFcfa } from './money';

const NNBSP = '\u202f';

describe('toFcfa', () => {
  it('accepte les entiers sous toutes leurs formes', () => {
    expect(toFcfa(500000n)).toBe(500000n);
    expect(toFcfa(200000)).toBe(200000n);
    expect(toFcfa('300000')).toBe(300000n);
    expect(toFcfa(`500${NNBSP}000`)).toBe(500000n);
    expect(toFcfa('-1500')).toBe(-1500n);
  });

  it('refuse les décimales et les valeurs non numériques', () => {
    expect(() => toFcfa(10.5)).toThrow(InvalidAmountError);
    expect(() => toFcfa('10,5')).toThrow(InvalidAmountError);
    expect(() => toFcfa('abc')).toThrow(InvalidAmountError);
    expect(() => toFcfa(Number.MAX_SAFE_INTEGER + 1)).toThrow(InvalidAmountError);
  });
});

describe('sumFcfa', () => {
  it('additionne sans perte de précision', () => {
    expect(sumFcfa([9007199254740993n, 1n])).toBe(9007199254740994n);
  });
});

describe('formatFcfa', () => {
  it('formate le scénario 3 du PRD', () => {
    expect(formatFcfa(500000n)).toBe(`500${NNBSP}000 FCFA`);
    expect(formatFcfa(200000n)).toBe(`200${NNBSP}000 FCFA`);
    expect(formatFcfa(500000n - 200000n)).toBe(`300${NNBSP}000 FCFA`);
  });

  it('gère les petits montants, les négatifs et l’option sans unité', () => {
    expect(formatFcfa(0n)).toBe('0 FCFA');
    expect(formatFcfa(999n)).toBe('999 FCFA');
    expect(formatFcfa(-1234567n)).toBe(`-1${NNBSP}234${NNBSP}567 FCFA`);
    expect(formatFcfa(1000n, { withUnit: false })).toBe(`1${NNBSP}000`);
  });
});
