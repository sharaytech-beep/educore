import { describe, expect, it } from 'vitest';
import { computeResults } from './engine';
import { GRADING_PRESETS } from './presets';
import type { GradingConfig, GradingPeriod } from './types';

/** Règle « examen d'UE » : EF par matière 40 %, ES par UE 60 %, rattrapage d'UE (relevé IUP-Santé). */
const config = structuredClone(GRADING_PRESETS.lmd_unit_exam.config) as GradingConfig;

const subjects = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `${prefix}${i + 1}`,
    label: `${prefix}${i + 1}`,
    coefficient: 1,
    credits: 0,
  }));

const periods: GradingPeriod[] = [
  {
    id: 's1',
    label: 'Semestre 1',
    units: [
      { id: 'ue1', label: 'UE 1', credits: 4, coefficient: 1, subjects: subjects('a', 4) },
      { id: 'ue2', label: 'UE 2', credits: 8, coefficient: 1, subjects: subjects('b', 2) },
    ],
  },
];

describe('composantes d’UE', () => {
  it('moyenne d’UE = 40 % de la moyenne des EF + 60 % de l’examen d’UE', () => {
    const r = computeResults(config, {
      periods,
      marks: {
        a1: { ef: 14 },
        a2: { ef: 12 },
        a3: { ef: 12.5 },
        a4: { ef: 15 },
        b1: { ef: 12 },
        b2: { ef: 12 },
      },
      unitMarks: { ue1: { es: 13 }, ue2: { es: 12 } },
    });
    const ue1 = r.periods[0]!.units[0]!;
    expect(ue1.components).toEqual([
      {
        key: 'ef',
        label: 'Évaluation formative',
        level: 'subject',
        share: 40,
        mark: 13.38,
        weighted: 5.35,
      },
      {
        key: 'es',
        label: 'Évaluation sommative',
        level: 'unit',
        share: 60,
        mark: 13,
        weighted: 7.8,
      },
    ]);
    expect(ue1.average).toBe(13.15);
    expect(ue1.status).toBe('validated');
    expect(ue1.subjects.map((s) => s.average)).toEqual([14, 12, 12.5, 15]);
    // Ligne 1 du relevé : EF 12, ES 12 → 4,80 + 7,20 = 12,00.
    const ue2 = r.periods[0]!.units[1]!;
    expect(ue2.components!.map((c) => c.weighted)).toEqual([4.8, 7.2]);
    expect(ue2.average).toBe(12);
    // Semestre pondéré par les crédits : (13,15 × 4 + 12 × 8) / 12.
    expect(r.periods[0]!.average).toBe(12.38);
    expect(r.periods[0]!.creditsEarned).toBe(12);
  });

  it('rattrapage d’UE : 7,20 en première session, 10 en seconde → UE validée à 10', () => {
    const r = computeResults(config, {
      periods: [{ ...periods[0]!, units: [periods[0]!.units[0]!] }],
      marks: { a1: { ef: 3 }, a2: { ef: 3 }, a3: { ef: 3 }, a4: { ef: 3 } },
      unitMarks: { ue1: { es: 10 } },
      unitRetakeMarks: { ue1: 10 },
    });
    const ue = r.periods[0]!.units[0]!;
    expect(ue.firstSessionAverage).toBe(7.2);
    expect(ue.retakeMark).toBe(10);
    expect(ue.retakeApplied).toBe(true);
    expect(ue.average).toBe(10);
    expect(ue.status).toBe('validated');
  });

  it('sans examen d’UE saisi : compté 0 (règle « zéro »), ou UE incomplète', () => {
    const marks = { a1: { ef: 12 }, a2: { ef: 12 }, a3: { ef: 12 }, a4: { ef: 12 } };
    const one = { periods: [{ ...periods[0]!, units: [periods[0]!.units[0]!] }], marks };
    expect(computeResults(config, one).periods[0]!.units[0]!.average).toBe(4.8);
    const strict = { ...config, missingAssessment: 'incomplete' as const };
    expect(computeResults(strict, one).periods[0]!.units[0]!.status).toBe('incomplete');
  });

  it('un rattrapage de matière est ignoré quand le rattrapage se fait par UE', () => {
    const r = computeResults(config, {
      periods: [{ ...periods[0]!, units: [periods[0]!.units[1]!] }],
      marks: { b1: { ef: 10 }, b2: { ef: 10 } },
      unitMarks: { ue2: { es: 10 } },
      retakeMarks: { b1: 20 },
    });
    expect(r.periods[0]!.units[0]!.average).toBe(10);
    expect(r.periods[0]!.units[0]!.subjects[0]!.retakeApplied).toBe(false);
  });
});
