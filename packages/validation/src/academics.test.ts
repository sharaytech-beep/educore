import { GRADING_PRESETS } from '@educore/shared';
import { describe, expect, it } from 'vitest';
import { gradingConfigSchema, gradingRuleSchema, periodLabel } from './academics';

describe('règles de calcul', () => {
  it('les modèles proposés sont valides', () => {
    for (const preset of Object.values(GRADING_PRESETS)) {
      expect(gradingConfigSchema.safeParse(preset.config).success).toBe(true);
    }
  });

  it('refuse un seuil au-dessus du barème et un plafond de rattrapage manquant', () => {
    const config = structuredClone(GRADING_PRESETS.lmd_compensation.config) as Record<
      string,
      unknown
    > & {
      subject: { passMark: number };
      retake: { policy: string; cap: number | null };
    };
    config.subject.passMark = 25;
    config.retake = { policy: 'capped', cap: null };
    const result = gradingConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    const messages = result.error!.issues.map((i) => i.message);
    expect(messages).toContain('Seuil de la matière : au plus 20 (le barème).');
    expect(messages).toContain('Indiquez le plafond du rattrapage.');
  });

  it('exige la formation pour une règle de formation', () => {
    const result = gradingRuleSchema.safeParse({
      scope: 'program',
      name: 'Règle',
      config: GRADING_PRESETS.lmd_strict.config,
    });
    expect(result.success).toBe(false);
  });
});

describe('libellés des périodes', () => {
  it('numérote les semestres sur le cursus et les trimestres dans le niveau', () => {
    expect(periodLabel('semester', 2, 2, 1)).toBe('Semestre 3');
    expect(periodLabel('trimester', 3, 2, 1)).toBe('Trimestre 1');
    expect(periodLabel('year', 1, 3, 1)).toBe('Année');
  });
});
