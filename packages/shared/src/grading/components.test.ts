import { describe, expect, it } from 'vitest';
import { componentMarks, subjectAverage, toRuleScale, type AssessmentMarks } from './components';
import { GRADING_PRESETS } from './presets';
import type { GradingConfig } from './types';

const lmd = structuredClone(GRADING_PRESETS.lmd_compensation.config) as GradingConfig; // cc 40 / exam 60, sur 20
const on20 = { kind: 'numeric', max: 20 } as const;
const on10 = { kind: 'numeric', max: 10 } as const;
const on100 = { kind: 'numeric', max: 100 } as const;
const abc = {
  kind: 'levels',
  levels: [
    { code: 'A', ratio: 1 },
    { code: 'B', ratio: 0.75 },
    { code: 'C', ratio: 0.5 },
    { code: 'NE', ratio: null },
  ],
} as const;

const a = (p: Partial<AssessmentMarks> & Pick<AssessmentMarks, 'grade'>): AssessmentMarks => ({
  component: 'cc',
  coefficient: 1,
  scale: on20,
  retake: false,
  ...p,
});

describe('conversion de barème', () => {
  it('ramène /10, /100 et les niveaux sur le barème de la règle', () => {
    const num = (v: ReturnType<typeof toRuleScale>) =>
      v === null || v === 'ABS' ? v : v.toNumber();
    expect(num(toRuleScale(on10, { state: 'graded', value: 7.5 }, 20))).toBe(15);
    expect(num(toRuleScale(on100, { state: 'graded', value: '64' }, 20))).toBe(12.8);
    expect(num(toRuleScale(abc, { state: 'graded', levelCode: 'B' }, 20))).toBe(15);
  });

  it('absent compte 0, dispensé et niveau non évalué ne comptent pas', () => {
    expect(toRuleScale(on20, { state: 'absent' }, 20)).toBe('ABS');
    expect(toRuleScale(on20, { state: 'exempt' }, 20)).toBeNull();
    expect(toRuleScale(abc, { state: 'graded', levelCode: 'NE' }, 20)).toBeNull();
    expect(toRuleScale(on20, undefined, 20)).toBeNull();
  });
});

describe('notes de composantes', () => {
  it('moyenne des évaluations d’une composante pondérée par leurs coefficients', () => {
    const { marks } = componentMarks(lmd, [
      a({ grade: { state: 'graded', value: 12 }, coefficient: 1 }),
      a({ grade: { state: 'graded', value: 8 }, scale: on10, coefficient: 2 }), // 16/20
      a({ component: 'exam', grade: { state: 'graded', value: 9 } }),
    ]);
    // (12 × 1 + 16 × 2) / 3 = 14,666…
    expect(Number(marks.cc)).toBeCloseTo(14.666667, 5);
    expect(Number(marks.exam)).toBe(9);
  });

  it('absent partout : ABS ; une absence parmi d’autres notes compte 0 ; dispensé ignoré', () => {
    expect(componentMarks(lmd, [a({ grade: { state: 'absent' } })]).marks.cc).toBe('ABS');
    const { marks } = componentMarks(lmd, [
      a({ grade: { state: 'absent' } }),
      a({ grade: { state: 'graded', value: 14 } }),
      a({ grade: { state: 'exempt' } }),
    ]);
    expect(Number(marks.cc)).toBe(7);
    expect(componentMarks(lmd, []).marks.exam).toBeNull();
  });
});

describe('moyenne de matière par le moteur', () => {
  const subject = { id: 's', label: 'Analyse 1', coefficient: 2, credits: 4 };

  it('applique les poids de la règle (40 / 60) et le seuil', () => {
    const { result } = subjectAverage(lmd, subject, [
      a({ grade: { state: 'graded', value: 12 } }),
      a({ component: 'exam', grade: { state: 'graded', value: 9 } }),
    ]);
    expect(result.average).toBe(10.2); // 12 × 0,4 + 9 × 0,6
    expect(result.status).toBe('validated');
  });

  it('rattrapage : la règle « meilleure note » retient la meilleure', () => {
    const { result } = subjectAverage(lmd, subject, [
      a({ grade: { state: 'graded', value: 6 } }),
      a({ component: 'exam', grade: { state: 'graded', value: 5 } }),
      a({ retake: true, component: 'exam', grade: { state: 'graded', value: 13 } }),
    ]);
    expect(result.firstSessionAverage).toBe(5.4);
    expect(result.retakeApplied).toBe(true);
    expect(result.average).toBe(13);
  });

  it('une autre règle donne un autre résultat (rien n’est codé en dur)', () => {
    const half = structuredClone(lmd);
    half.assessments = [
      { key: 'cc', label: 'CC', weight: 1 },
      { key: 'exam', label: 'Examen', weight: 1 },
    ];
    half.subject.passMark = 11;
    const { result } = subjectAverage(half, subject, [
      a({ grade: { state: 'graded', value: 12 } }),
      a({ component: 'exam', grade: { state: 'graded', value: 9 } }),
    ]);
    expect(result.average).toBe(10.5);
    expect(result.status).toBe('failed');
  });
});
