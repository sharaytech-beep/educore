import { describe, expect, it } from 'vitest';
import {
  classStats,
  isBorderline,
  mentionFor,
  proposeDecision,
  ranks,
  withJuryPoints,
} from '../deliberation-rules';

const mentions = [
  { label: 'Passable', minAverage: 10 },
  { label: 'Assez bien', minAverage: 12 },
  { label: 'Bien', minAverage: 14 },
  { label: 'Très bien', minAverage: 16 },
];

describe('décision proposée', () => {
  it('période : admis, rattrapage ou ajourné, en attente si incomplet', () => {
    expect(proposeDecision('period', 'normal', 'validated', true)).toBe('admitted');
    expect(proposeDecision('period', 'normal', 'compensated', true)).toBe('admitted');
    expect(proposeDecision('period', 'normal', 'failed', true)).toBe('retake');
    expect(proposeDecision('period', 'normal', 'failed', false)).toBe('adjourned');
    expect(proposeDecision('period', 'retake', 'failed', true)).toBe('adjourned');
    expect(proposeDecision('period', 'normal', 'incomplete', true)).toBe('pending');
  });

  it('année : admis, validation conditionnelle, rattrapage ou redoublement', () => {
    expect(proposeDecision('year', 'normal', 'admitted', true)).toBe('admitted');
    expect(proposeDecision('year', 'normal', 'admitted_with_debts', true)).toBe('conditional');
    // Dernier niveau : pas de niveau suivant, donc pas de passage conditionnel.
    expect(proposeDecision('year', 'retake', 'admitted_with_debts', true, true)).toBe('repeat');
    expect(proposeDecision('year', 'normal', 'admitted_with_debts', true, true)).toBe('retake');
    expect(proposeDecision('year', 'normal', 'repeat', true)).toBe('retake');
    expect(proposeDecision('year', 'retake', 'repeat', true)).toBe('repeat');
    expect(proposeDecision('year', 'normal', 'incomplete', true)).toBe('pending');
  });
});

describe('mention, cas limites, rangs', () => {
  it('mention la plus haute atteinte, seulement pour un admis', () => {
    expect(mentionFor(13.2, 'admitted', mentions)).toBe('Assez bien');
    expect(mentionFor(16, 'admitted', mentions)).toBe('Très bien');
    expect(mentionFor(9.5, 'admitted', mentions)).toBeNull();
    expect(mentionFor(15, 'conditional', mentions)).toBeNull();
    expect(mentionFor(15, 'admitted', [])).toBeNull();
  });

  it('cas limite : moyenne ou UE juste sous le seuil', () => {
    expect(isBorderline(9.6, 10, 0.5, [], 10)).toBe(true);
    expect(isBorderline(9.4, 10, 0.5, [], 10)).toBe(false);
    expect(isBorderline(12, 10, 0.5, [{ average: 9.75, status: 'failed' }], 10)).toBe(true);
    expect(isBorderline(12, 10, 0.5, [{ average: 9.75, status: 'compensated' }], 10)).toBe(false);
    expect(isBorderline(9.9, 10, 0, [], 10)).toBe(false);
  });

  it('rangs ex aequo, statistiques, points de jury plafonnés', () => {
    const r = ranks([
      { key: 'a', value: 15 },
      { key: 'b', value: 17.79 },
      { key: 'c', value: 15 },
      { key: 'd', value: 5.13 },
      { key: 'e', value: null },
    ]);
    expect([...r.entries()]).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 2],
      ['d', 4],
    ]);
    expect(classStats([15, 17.79, 15, 5.13, null])).toEqual({
      headcount: 5,
      average: 13.23,
      min: 5.13,
      max: 17.79,
    });
    expect(withJuryPoints(9.75, 0.25, 20)).toBe(10);
    expect(withJuryPoints(19.9, 1, 20)).toBe(20);
    expect(withJuryPoints(null, 1, 20)).toBeNull();
  });
});
