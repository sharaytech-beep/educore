import { describe, expect, it } from 'vitest';
import { computeResults, GradingInputError } from './engine';
import { GRADING_PRESETS } from './presets';
import { Rational, weightedMean } from './rational';
import type { GradingConfig, GradingInput, GradingPeriod, MarkValue } from './types';

/** Copie modifiable d'un modèle, avec une seule composante « examen » sauf mention contraire. */
function rule(
  key: keyof typeof GRADING_PRESETS,
  patch: (c: GradingConfig) => void = () => undefined,
): GradingConfig {
  const config = structuredClone(GRADING_PRESETS[key].config) as GradingConfig;
  config.assessments = [{ key: 'exam', label: 'Examen', weight: 1 }];
  patch(config);
  return config;
}

/**
 * Licence 1 : S1 = UE1 (6 crédits : Maths coef 2, Physique coef 1) + UE2 (4 crédits : Anglais) ;
 * S2 = UE3 (10 crédits : Informatique).
 */
const L1: GradingPeriod[] = [
  {
    id: 's1',
    label: 'Semestre 1',
    units: [
      {
        id: 'ue1',
        label: 'UE1 Sciences',
        credits: 6,
        coefficient: 2,
        subjects: [
          { id: 'maths', label: 'Mathématiques', coefficient: 2, credits: 3 },
          { id: 'phys', label: 'Physique', coefficient: 1, credits: 3 },
        ],
      },
      {
        id: 'ue2',
        label: 'UE2 Langues',
        credits: 4,
        coefficient: 1,
        subjects: [{ id: 'en', label: 'Anglais', coefficient: 1, credits: 4 }],
      },
    ],
  },
  {
    id: 's2',
    label: 'Semestre 2',
    units: [
      {
        id: 'ue3',
        label: 'UE3 Informatique',
        credits: 10,
        coefficient: 1,
        subjects: [{ id: 'info', label: 'Informatique', coefficient: 1, credits: 10 }],
      },
    ],
  },
];

function exams(marks: Record<string, MarkValue>, periods = L1): GradingInput {
  return {
    periods,
    marks: Object.fromEntries(Object.entries(marks).map(([id, v]) => [id, { exam: v }])),
  };
}

const unitOf = (r: ReturnType<typeof computeResults>, id: string) =>
  r.periods.flatMap((p) => p.units).find((u) => u.id === id)!;
const subjectOf = (r: ReturnType<typeof computeResults>, id: string) =>
  r.periods.flatMap((p) => p.units.flatMap((u) => u.subjects)).find((s) => s.id === id)!;

describe('Rational', () => {
  it('lit les décimaux en virgule ou en point, sans erreur binaire', () => {
    expect(Rational.parse('12,5').compare(Rational.parse(12.5))).toBe(0);
    expect(Rational.parse('0.1').add(Rational.parse('0.2')).compare(Rational.parse('0.3'))).toBe(0);
    expect(() => Rational.parse('abc')).toThrow(RangeError);
  });

  it('arrondit 9,995 à 10,00 au plus proche et à 9,99 par troncature', () => {
    const v = Rational.parse('9.995');
    expect(v.round(2, 'half_up').toFixed(2)).toBe('10.00');
    expect(v.round(2, 'truncate').toFixed(2)).toBe('9.99');
  });

  it('calcule une moyenne pondérée exacte', () => {
    const mean = weightedMean([
      { value: Rational.parse(10), weight: Rational.parse(1) },
      { value: Rational.parse(11), weight: Rational.parse(2) },
    ]);
    expect(mean!.compare(Rational.of(32n, 3n))).toBe(0);
    expect(weightedMean([])).toBeNull();
  });
});

describe('LMD avec compensation', () => {
  const config = rule('lmd_compensation');

  it('compense les matières dans l’UE', () => {
    const r = computeResults(config, exams({ maths: 12, phys: 7, en: 12, info: 12 }));
    expect(subjectOf(r, 'phys').status).toBe('failed');
    expect(unitOf(r, 'ue1').average).toBe(10.33); // (12×2 + 7) / 3
    expect(unitOf(r, 'ue1').status).toBe('validated');
    expect(r.decision).toBe('admitted');
    expect(r.creditsEarned).toBe(20);
  });

  it('compense une UE par la moyenne du semestre (pondérée par les crédits)', () => {
    const r = computeResults(config, exams({ maths: 12, phys: 12, en: 8, info: 12 }));
    expect(r.periods[0]!.average).toBe(10.4); // (12×6 + 8×4) / 10
    expect(unitOf(r, 'ue2').status).toBe('compensated');
    expect(r.periods[0]!.status).toBe('compensated');
    expect(r.periods[0]!.creditsEarned).toBe(10);
    expect(r.notes.some((n) => n.includes('UE2 Langues : compensée'))).toBe(true);
  });

  it('respecte le plancher de compensation', () => {
    const floored = rule('lmd_compensation', (c) => {
      c.period.compensationFloor = 9;
      c.year.compensation = false;
    });
    const r = computeResults(floored, exams({ maths: 12, phys: 12, en: 8, info: 12 }));
    expect(unitOf(r, 'ue2').status).toBe('failed');
    expect(r.periods[0]!.status).toBe('failed');
    expect(r.periods[0]!.creditsEarned).toBe(6);
    expect(r.decision).toBe('repeat');
  });

  it('compense un semestre par la moyenne annuelle', () => {
    const r = computeResults(config, exams({ maths: 9, phys: 9, en: 9, info: 12 }));
    expect(r.periods[0]!.average).toBe(9);
    expect(r.average).toBe(10.5); // S1 et S2 pèsent 10 crédits chacun
    expect(r.periods[0]!.status).toBe('compensated');
    expect(r.creditsEarned).toBe(20);
    expect(r.decision).toBe('admitted');
  });

  it('sans compensation annuelle, le semestre reste non validé', () => {
    const noYear = rule('lmd_compensation', (c) => (c.year.compensation = false));
    const r = computeResults(noYear, exams({ maths: 9, phys: 9, en: 9, info: 12 }));
    expect(r.periods[0]!.status).toBe('failed');
    expect(r.creditsEarned).toBe(10);
    expect(r.decision).toBe('repeat');
  });

  it('une note éliminatoire bloque toute compensation', () => {
    const elim = rule('lmd_compensation', (c) => (c.subject.eliminatoryMark = 5));
    const r = computeResults(elim, exams({ maths: 16, phys: 4, en: 15, info: 15 }));
    expect(unitOf(r, 'ue1').average).toBe(12); // (32 + 4) / 3
    expect(subjectOf(r, 'phys').eliminatory).toBe(true);
    expect(unitOf(r, 'ue1').status).toBe('failed');
    expect(r.periods[0]!.status).toBe('failed');
    expect(r.creditsEarned).toBe(14);
  });

  it('passage avec dettes au-delà du pourcentage de crédits fixé', () => {
    const debts = rule('lmd_compensation', (c) => {
      c.period.compensation = false;
      c.year.compensation = false;
      c.year.conditionalCreditsPercent = 75;
    });
    const r = computeResults(debts, exams({ maths: 12, phys: 12, en: 5, info: 12 }));
    expect(r.creditsEarned).toBe(16);
    expect(r.decision).toBe('admitted_with_debts');
    const r2 = computeResults(debts, exams({ maths: 5, phys: 5, en: 12, info: 12 }));
    expect(r2.creditsEarned).toBe(14);
    expect(r2.decision).toBe('repeat');
  });

  it('une UE capitalisée est acquise sans nouvelles notes', () => {
    const periods = structuredClone(L1);
    periods[0]!.units[1]!.capitalizedAverage = '11.5';
    const r = computeResults(config, exams({ maths: 12, phys: 12, info: 12 }, periods));
    expect(unitOf(r, 'ue2').status).toBe('capitalized');
    expect(unitOf(r, 'ue2').creditsEarned).toBe(4);
    expect(r.periods[0]!.status).toBe('validated');
    expect(r.decision).toBe('admitted');
  });

  it('une note manquante rend le résultat incomplet', () => {
    const r = computeResults(config, exams({ maths: 12, phys: 12, en: 12 }));
    expect(subjectOf(r, 'info').status).toBe('incomplete');
    expect(r.periods[1]!.status).toBe('incomplete');
    expect(r.average).toBeNull();
    expect(r.decision).toBe('incomplete');
  });
});

describe('LMD sans compensation', () => {
  const config = rule('lmd_strict');

  it('exige chaque matière, même si la moyenne de l’UE dépasse 10', () => {
    const r = computeResults(config, exams({ maths: 12, phys: 9, en: 12, info: 12 }));
    expect(unitOf(r, 'ue1').average).toBe(11);
    expect(unitOf(r, 'ue1').status).toBe('failed');
    expect(r.periods[0]!.status).toBe('failed');
    expect(r.creditsEarned).toBe(14);
    expect(r.decision).toBe('repeat');
  });

  it('valide tout quand chaque matière est acquise', () => {
    const r = computeResults(config, exams({ maths: 10, phys: 10, en: 10, info: 10 }));
    expect(r.decision).toBe('admitted');
    expect(r.periods.every((p) => p.status === 'validated')).toBe(true);
  });
});

describe('Système classique avec coefficients', () => {
  const T: GradingPeriod[] = [
    {
      id: 't1',
      label: 'Trimestre 1',
      units: [
        {
          id: 'g1',
          label: 'Matières',
          credits: 0,
          coefficient: 1,
          subjects: [
            { id: 'maths', label: 'Mathématiques', coefficient: 4, credits: 0 },
            { id: 'fr', label: 'Français', coefficient: 2, credits: 0 },
            { id: 'en', label: 'Anglais', coefficient: 1, credits: 0 },
          ],
        },
      ],
    },
    {
      id: 't2',
      label: 'Trimestre 2',
      units: [
        {
          id: 'g2',
          label: 'Matières',
          credits: 0,
          coefficient: 1,
          subjects: [{ id: 'info', label: 'Informatique', coefficient: 7, credits: 0 }],
        },
      ],
    },
  ];

  it('moyenne pondérée par les coefficients', () => {
    const r = computeResults(
      rule('classic_coefficients'),
      exams({ maths: 8, fr: 14, en: 13, info: 11 }, T),
    );
    expect(r.periods[0]!.average).toBe(10.43); // (32 + 28 + 13) / 7
    expect(r.periods[0]!.status).toBe('validated');
    expect(r.average).toBe(10.72); // (10.43×7 + 11×7) / 14 = 10.715
    expect(r.decision).toBe('admitted');
  });

  it('compensation entre périodes selon la règle', () => {
    const marks = { maths: 9, fr: 9, en: 9, info: 12 };
    expect(computeResults(rule('classic_coefficients'), exams(marks, T)).decision).toBe('admitted');
    const strict = rule('classic_coefficients', (c) => (c.year.compensation = false));
    expect(computeResults(strict, exams(marks, T)).decision).toBe('repeat');
  });

  it('note éliminatoire en classique', () => {
    const elim = rule('classic_coefficients', (c) => (c.subject.eliminatoryMark = 6));
    const r = computeResults(elim, exams({ maths: 18, fr: 14, en: 5, info: 15 }, T));
    expect(r.periods[0]!.status).toBe('failed');
    expect(r.decision).toBe('repeat');
  });
});

describe('Composantes, absences, rattrapage, barème', () => {
  const twoParts = (mode: GradingConfig['missingAssessment']) =>
    rule('lmd_compensation', (c) => {
      c.assessments = [
        { key: 'cc', label: 'Contrôle continu', weight: 40 },
        { key: 'exam', label: 'Examen', weight: 60 },
      ];
      c.missingAssessment = mode;
    });
  const one: GradingPeriod[] = [
    {
      id: 's',
      label: 'S1',
      units: [
        {
          id: 'u',
          label: 'UE',
          credits: 5,
          coefficient: 1,
          subjects: [{ id: 'm', label: 'Matière', coefficient: 1, credits: 5 }],
        },
      ],
    },
  ];

  it('pondère contrôle continu et examen (40/60)', () => {
    const r = computeResults(twoParts('zero'), { periods: one, marks: { m: { cc: 8, exam: 13 } } });
    expect(subjectOf(r, 'm').average).toBe(11); // 8×0,4 + 13×0,6
  });

  it('composante manquante : zéro, ignorée ou incomplète', () => {
    const input = { periods: one, marks: { m: { cc: null, exam: 15 } } };
    expect(subjectOf(computeResults(twoParts('zero'), input), 'm').average).toBe(9);
    expect(subjectOf(computeResults(twoParts('ignore'), input), 'm').average).toBe(15);
    expect(subjectOf(computeResults(twoParts('incomplete'), input), 'm').status).toBe('incomplete');
  });

  it('absence comptée zéro', () => {
    const r = computeResults(twoParts('ignore'), {
      periods: one,
      marks: { m: { cc: 'ABS', exam: 15 } },
    });
    expect(subjectOf(r, 'm').average).toBe(9);
  });

  it('rattrapage : meilleure note, remplacement, plafond', () => {
    const input = (first: number, retake: number): GradingInput => ({
      periods: one,
      marks: { m: { exam: first } },
      retakeMarks: { m: retake },
    });
    const best = rule('lmd_compensation');
    expect(subjectOf(computeResults(best, input(8, 12)), 'm').average).toBe(12);
    expect(subjectOf(computeResults(best, input(8, 6)), 'm').average).toBe(8);
    const replace = rule('lmd_compensation', (c) => (c.retake.policy = 'replace'));
    expect(subjectOf(computeResults(replace, input(12, 9)), 'm').average).toBe(9);
    const capped = rule('lmd_compensation', (c) => (c.retake = { policy: 'capped', cap: 10 }));
    const r = computeResults(capped, input(8, 14));
    expect(subjectOf(r, 'm').average).toBe(10);
    expect(subjectOf(r, 'm').firstSessionAverage).toBe(8);
    expect(subjectOf(r, 'm').retakeApplied).toBe(true);
    const replaceCapped = rule(
      'lmd_compensation',
      (c) => (c.retake = { policy: 'replace_capped', cap: 10 }),
    );
    expect(subjectOf(computeResults(replaceCapped, input(8, 14)), 'm').average).toBe(10);
    expect(subjectOf(computeResults(replaceCapped, input(8, 5)), 'm').average).toBe(5);
  });

  it('moyenne annuelle : périodes pondérées par défaut, ou moyenne simple des semestres', () => {
    const marks = {
      maths: { exam: 12 },
      phys: { exam: 12 },
      en: { exam: 12 },
      info: { exam: 16 },
    };
    const weighted = rule('lmd_compensation', (c) => (c.period.average = 'coefficient'));
    // S1 pèse 3 (coefficients 2 + 1), S2 pèse 1.
    expect(computeResults(weighted, { periods: L1, marks }).average).toBe(13);
    const equal = rule('lmd_compensation', (c) => {
      c.period.average = 'coefficient';
      c.year.periodWeight = 'equal';
    });
    expect(computeResults(equal, { periods: L1, marks }).average).toBe(14);
  });

  it('arrondi décidant du seuil : 9,995 au plus proche, tronqué ou exact', () => {
    const halves = (rounding: GradingConfig['scale']['rounding']) =>
      rule('lmd_compensation', (c) => {
        c.assessments = [
          { key: 'a', label: 'A', weight: 1 },
          { key: 'b', label: 'B', weight: 1 },
        ];
        c.scale.rounding = rounding;
      });
    const input = { periods: one, marks: { m: { a: '9.99', b: '10' } } };
    expect(subjectOf(computeResults(halves('half_up'), input), 'm').status).toBe('validated');
    expect(subjectOf(computeResults(halves('truncate'), input), 'm').status).toBe('failed');
    const exact = computeResults(halves('none'), input);
    expect(subjectOf(exact, 'm').status).toBe('failed');
    expect(subjectOf(exact, 'm').average).toBe(9.995);
  });

  it('refuse une note hors barème ou illisible', () => {
    const config = rule('lmd_compensation');
    expect(() => computeResults(config, exams({ m: 21 }, one))).toThrow(GradingInputError);
    expect(() => computeResults(config, exams({ m: -1 }, one))).toThrow(/entre 0 et 20/);
    expect(() => computeResults(config, exams({ m: 'douze' }, one))).toThrow(GradingInputError);
  });

  it('barème sur 100', () => {
    const on100 = rule('lmd_compensation', (c) => {
      c.scale.max = 100;
      c.subject.passMark = 50;
      c.unit.passMark = 50;
      c.period.passMark = 50;
      c.year.passMark = 50;
    });
    const r = computeResults(on100, exams({ m: 75 }, one));
    expect(r.decision).toBe('admitted');
  });
});
