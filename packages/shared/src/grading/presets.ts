import type { GradingConfig } from './types';

/**
 * Règles de départ proposées à la création d'une règle (l'établissement les ajuste ensuite).
 * Ce sont des modèles, jamais des valeurs imposées : le calcul lit toujours la règle enregistrée en base.
 */
export const GRADING_PRESETS = {
  lmd_compensation: {
    label: 'LMD avec compensation',
    description:
      'Matières compensées dans l’UE, UE compensées dans le semestre, semestres compensés dans l’année ; UE capitalisées.',
    config: {
      version: 1,
      system: 'lmd',
      scale: { max: 20, decimals: 2, rounding: 'half_up' },
      assessments: [
        { key: 'cc', label: 'Contrôle continu', weight: 40 },
        { key: 'exam', label: 'Examen', weight: 60 },
      ],
      missingAssessment: 'zero',
      subject: { passMark: 10, eliminatoryMark: null },
      unit: { average: 'coefficient', passMark: 10, compensation: true },
      period: { average: 'credits', passMark: 10, compensation: true, compensationFloor: null },
      year: { passMark: 10, compensation: true, conditionalCreditsPercent: null },
      capitalizeUnits: true,
      retake: { policy: 'best', cap: null },
    },
  },
  lmd_unit_exam: {
    label: 'LMD avec examen d’UE',
    description:
      'Évaluation formative par matière (40 %), examen et rattrapage notés une fois par UE (60 %) ; UE compensées dans le semestre.',
    config: {
      version: 1,
      system: 'lmd',
      scale: { max: 20, decimals: 2, rounding: 'half_up' },
      assessments: [
        { key: 'ef', label: 'Évaluation formative', weight: 40, level: 'subject' },
        { key: 'es', label: 'Évaluation sommative', weight: 60, level: 'unit' },
      ],
      missingAssessment: 'zero',
      subject: { passMark: 10, eliminatoryMark: null },
      unit: { average: 'coefficient', passMark: 10, compensation: true },
      period: { average: 'credits', passMark: 10, compensation: true, compensationFloor: null },
      year: { passMark: 10, compensation: true, conditionalCreditsPercent: null },
      capitalizeUnits: true,
      retake: { policy: 'best', cap: null, level: 'unit' },
    },
  },
  lmd_strict: {
    label: 'LMD sans compensation',
    description: 'Chaque matière doit être acquise ; ni compensation entre UE ni entre semestres.',
    config: {
      version: 1,
      system: 'lmd',
      scale: { max: 20, decimals: 2, rounding: 'half_up' },
      assessments: [
        { key: 'cc', label: 'Contrôle continu', weight: 40 },
        { key: 'exam', label: 'Examen', weight: 60 },
      ],
      missingAssessment: 'zero',
      subject: { passMark: 10, eliminatoryMark: null },
      unit: { average: 'coefficient', passMark: 10, compensation: false },
      period: { average: 'credits', passMark: 10, compensation: false, compensationFloor: null },
      year: { passMark: 10, compensation: false, conditionalCreditsPercent: null },
      capitalizeUnits: true,
      retake: { policy: 'best', cap: null },
    },
  },
  classic_coefficients: {
    label: 'Classique avec coefficients',
    description:
      'Moyenne générale pondérée par les coefficients des matières ; admis à 10 de moyenne annuelle.',
    config: {
      version: 1,
      system: 'classic',
      scale: { max: 20, decimals: 2, rounding: 'half_up' },
      assessments: [
        { key: 'cc', label: 'Devoirs', weight: 50 },
        { key: 'exam', label: 'Composition', weight: 50 },
      ],
      missingAssessment: 'zero',
      subject: { passMark: 10, eliminatoryMark: null },
      unit: { average: 'coefficient', passMark: 10, compensation: true },
      period: { average: 'coefficient', passMark: 10, compensation: true, compensationFloor: null },
      year: { passMark: 10, compensation: true, conditionalCreditsPercent: null },
      capitalizeUnits: false,
      retake: { policy: 'best', cap: null },
    },
  },
} as const satisfies Record<string, { label: string; description: string; config: GradingConfig }>;

export type GradingPresetKey = keyof typeof GRADING_PRESETS;
