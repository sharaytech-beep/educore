import type {
  GradingConfig,
  GradingPeriod,
  GradingResult,
  PeriodStatus,
  SubjectStatus,
  UnitStatus,
  YearDecision,
} from '@educore/shared';
import { z } from 'zod';
import { archivableListQuerySchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

// ─── Outils ────────────────────────────────────────────────────────────────────

const required = (max: number) =>
  z
    .string({ error: 'Ce champ est obligatoire.' })
    .trim()
    .min(1, 'Ce champ est obligatoire.')
    .max(max, `${max} caractères au maximum.`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au maximum.`)
    .transform((v) => (v === '' ? null : v))
    .nullish();

const code = z
  .string({ error: 'Le code est obligatoire.' })
  .trim()
  .min(1, 'Le code est obligatoire.')
  .max(20, '20 caractères au maximum.')
  .regex(/^[A-Za-z0-9_.-]+$/, 'Lettres, chiffres, points, tirets et soulignés uniquement.');

const optionalUuid = uuidSchema.nullish();

const int = (label: string, min: number, max: number) =>
  z.coerce
    .number({ error: `${label} : nombre attendu.` })
    .int(`${label} : nombre entier attendu.`)
    .min(min, `${label} : au moins ${min}.`)
    .max(max, `${label} : au plus ${max}.`);

/** Coefficient : positif, deux décimales au plus (stocké en Decimal(5,2)). */
const coefficient = z.coerce
  .number({ error: 'Coefficient : nombre attendu.' })
  .positive('Le coefficient doit être positif.')
  .max(999, 'Coefficient trop grand.')
  .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, 'Deux décimales au plus.');

// ─── Libellés ──────────────────────────────────────────────────────────────────

export const DEGREE_SYSTEMS = ['lmd', 'classic', 'modular'] as const;
export type DegreeSystem = (typeof DEGREE_SYSTEMS)[number];
export const DEGREE_SYSTEM_LABELS: Record<DegreeSystem, string> = {
  lmd: 'LMD (UE et crédits)',
  classic: 'Classique (coefficients)',
  modular: 'Modulaire',
};

export const PERIOD_KINDS = ['semester', 'trimester', 'year', 'module'] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];
export const PERIOD_KIND_LABELS: Record<PeriodKind, { one: string; many: string; short: string }> =
  {
    semester: { one: 'Semestre', many: 'semestres', short: 'S' },
    trimester: { one: 'Trimestre', many: 'trimestres', short: 'T' },
    year: { one: 'Année', many: 'années', short: 'A' },
    module: { one: 'Module', many: 'modules', short: 'M' },
  };

/**
 * Libellé d'une période d'un niveau : les semestres se numérotent sur tout le cursus (L2 → S3 et S4), les
 * trimestres et modules dans le niveau.
 */
export function periodLabel(
  kind: PeriodKind,
  periodsPerLevel: number,
  rank: number,
  index: number,
): string {
  const { one } = PERIOD_KIND_LABELS[kind];
  if (kind === 'year') return one;
  const number = kind === 'semester' ? (rank - 1) * periodsPerLevel + index : index;
  return `${one} ${number}`;
}

export const PROGRAM_TYPES = [
  'university',
  'professional',
  'continuing',
  'degree',
  'certification',
  'short',
  'work_study',
] as const;
export type ProgramType = (typeof PROGRAM_TYPES)[number];
export const PROGRAM_TYPE_LABELS: Record<ProgramType, string> = {
  university: 'Universitaire',
  professional: 'Professionnelle',
  continuing: 'Continue',
  degree: 'Diplômante',
  certification: 'Certifiante',
  short: 'Courte',
  work_study: 'En alternance',
};

export const COURSE_TYPES = [
  'lecture',
  'tutorial',
  'practical',
  'internship',
  'project',
  'seminar',
] as const;
export type CourseType = (typeof COURSE_TYPES)[number];
export const COURSE_TYPE_LABELS: Record<CourseType, string> = {
  lecture: 'Cours magistral',
  tutorial: 'Travaux dirigés',
  practical: 'Travaux pratiques',
  internship: 'Stage',
  project: 'Projet',
  seminar: 'Séminaire',
};

export const GRADING_SCOPES = ['institution', 'degree', 'program'] as const;
export type GradingScope = (typeof GRADING_SCOPES)[number];
export const GRADING_SCOPE_LABELS: Record<GradingScope, string> = {
  institution: 'Tout l’établissement',
  degree: 'Un diplôme',
  program: 'Une formation',
};

export const YEAR_DECISION_LABELS: Record<YearDecision, string> = {
  admitted: 'Admis',
  admitted_with_debts: 'Admis avec dettes',
  repeat: 'Ajourné',
  incomplete: 'Incomplet',
};
export const UNIT_STATUS_LABELS: Record<UnitStatus, string> = {
  validated: 'Validée',
  compensated: 'Compensée',
  capitalized: 'Capitalisée',
  failed: 'Non validée',
  incomplete: 'Incomplète',
};
export const PERIOD_STATUS_LABELS: Record<PeriodStatus, string> = {
  validated: 'Validé',
  compensated: 'Validé par compensation',
  failed: 'Non validé',
  incomplete: 'Incomplet',
};
export const SUBJECT_STATUS_LABELS: Record<SubjectStatus, string> = {
  validated: 'Acquise',
  failed: 'Non acquise',
  incomplete: 'Incomplète',
};

// ─── Diplômes, formations, niveaux, spécialités ───────────────────────────────

export const degreeSchema = z.object({
  code,
  name: required(150),
  cycle: optionalText(60),
  system: z.enum(DEGREE_SYSTEMS, { error: 'Système pédagogique inconnu.' }),
  periodKind: z.enum(PERIOD_KINDS, { error: 'Découpage inconnu.' }),
  periodsPerLevel: int('Périodes par niveau', 1, 12),
  description: optionalText(1000),
});
export const updateDegreeSchema = degreeSchema.partial();
export type DegreeInput = z.infer<typeof degreeSchema>;
export type UpdateDegreeInput = z.infer<typeof updateDegreeSchema>;

export const programSchema = z.object({
  degreeId: uuidSchema,
  departmentId: optionalUuid,
  code,
  name: required(200),
  type: z.enum(PROGRAM_TYPES, { error: 'Type de formation inconnu.' }),
  description: optionalText(1000),
  accreditation: optionalText(1500),
});
export const updateProgramSchema = programSchema.partial();
export type ProgramInput = z.infer<typeof programSchema>;
export type UpdateProgramInput = z.infer<typeof updateProgramSchema>;

export const programListQuerySchema = archivableListQuerySchema.extend({
  degreeId: uuidSchema.optional(),
  departmentId: uuidSchema.optional(),
});
export type ProgramListQuery = z.infer<typeof programListQuerySchema>;

export const levelSchema = z.object({
  code,
  name: required(100),
  rank: int('Rang', 1, 20),
});
export const updateLevelSchema = levelSchema.partial();
export type LevelInput = z.infer<typeof levelSchema>;
export type UpdateLevelInput = z.infer<typeof updateLevelSchema>;

export const specializationSchema = z.object({ code, name: required(150) });
export const updateSpecializationSchema = specializationSchema.partial();
export type SpecializationInput = z.infer<typeof specializationSchema>;
export type UpdateSpecializationInput = z.infer<typeof updateSpecializationSchema>;

// ─── Création simplifiée d'une filière (D-110) ─────────────────────────────────

/**
 * Types de formation proposés à la création d'une filière : ils fixent le diplôme, les niveaux et donc le nombre de
 * bulletins. Ce ne sont que des valeurs de départ : le diplôme et les niveaux restent modifiables en base.
 */
export const PROGRAM_FORMATS = ['licence', 'one_year', 'two_years', 'master'] as const;
export type ProgramFormat = (typeof PROGRAM_FORMATS)[number];

export interface ProgramFormatPreset {
  label: string;
  summary: string;
  degree: Omit<DegreeInput, 'description'> & { cycle: string };
  type: ProgramType;
  levels: Array<{ code: string; name: string }>;
}

export const PROGRAM_FORMAT_PRESETS: Record<ProgramFormat, ProgramFormatPreset> = {
  licence: {
    label: 'Licence',
    summary: '3 ans · 6 semestres · 6 bulletins',
    degree: {
      code: 'LIC',
      name: 'Licence',
      cycle: 'Licence',
      system: 'lmd',
      periodKind: 'semester',
      periodsPerLevel: 2,
    },
    type: 'university',
    levels: [
      { code: 'L1', name: 'Licence 1' },
      { code: 'L2', name: 'Licence 2' },
      { code: 'L3', name: 'Licence 3' },
    ],
  },
  one_year: {
    label: 'Formation de 10 mois',
    summary: '10 mois · 1 seul bulletin',
    degree: {
      code: 'F10M',
      name: 'Formation de 10 mois',
      cycle: 'Formation professionnelle',
      system: 'classic',
      periodKind: 'year',
      periodsPerLevel: 1,
    },
    type: 'professional',
    levels: [{ code: 'AN1', name: 'Année unique' }],
  },
  two_years: {
    label: 'Formation de 2 ans',
    summary: '2 ans · 1 bulletin par an',
    degree: {
      code: 'F2A',
      name: 'Formation de 2 ans',
      cycle: 'Formation professionnelle',
      system: 'classic',
      periodKind: 'year',
      periodsPerLevel: 1,
    },
    type: 'professional',
    levels: [
      { code: 'AN1', name: '1re année' },
      { code: 'AN2', name: '2e année' },
    ],
  },
  master: {
    label: 'Master',
    summary: '2 ans · 4 semestres · 4 bulletins',
    degree: {
      code: 'MAST',
      name: 'Master',
      cycle: 'Master',
      system: 'lmd',
      periodKind: 'semester',
      periodsPerLevel: 2,
    },
    type: 'university',
    levels: [
      { code: 'M1', name: 'Master 1' },
      { code: 'M2', name: 'Master 2' },
    ],
  },
};

/** Bulletins attendus sur tout le cursus, dans l'ordre : 6 pour une licence, un seul pour une formation de 10 mois. */
export function programBulletins(
  degree: { periodKind: PeriodKind; periodsPerLevel: number },
  levels: Array<{ id: string; name: string; rank: number }>,
): Array<{ levelId: string; periodIndex: number; label: string }> {
  const sorted = [...levels].sort((a, b) => a.rank - b.rank);
  const single = sorted.length * degree.periodsPerLevel === 1;
  return sorted.flatMap((level) =>
    Array.from({ length: degree.periodsPerLevel }, (_, i) => i + 1).map((periodIndex) => ({
      levelId: level.id,
      periodIndex,
      label: single
        ? 'Bulletin unique'
        : degree.periodKind === 'semester'
          ? periodLabel(degree.periodKind, degree.periodsPerLevel, level.rank, periodIndex)
          : degree.periodsPerLevel === 1
            ? level.name
            : `${level.name} · ${periodLabel(degree.periodKind, degree.periodsPerLevel, level.rank, periodIndex)}`,
    })),
  );
}

/**
 * Niveaux qui manquent à une licence ou à un master (ex. L1 et L2 quand seule la L3 a été reprise) : sans eux, le
 * cursus n'a pas tous ses bulletins.
 */
export function missingLevels(
  degree: { name: string; cycle: string | null; periodKind: PeriodKind; periodsPerLevel: number },
  levels: Array<{ code: string; rank: number }>,
): LevelInput[] {
  if (degree.periodKind !== 'semester' || degree.periodsPerLevel !== 2) return [];
  const family = `${degree.name} ${degree.cycle ?? ''}`.toLowerCase();
  const format = family.includes('licence')
    ? 'licence'
    : family.includes('master')
      ? 'master'
      : null;
  if (!format) return [];
  return PROGRAM_FORMAT_PRESETS[format].levels
    .map((level, i) => ({ ...level, rank: i + 1 }))
    .filter(
      (wanted) =>
        !levels.some(
          (l) => l.rank === wanted.rank || l.code.toLowerCase() === wanted.code.toLowerCase(),
        ),
    );
}

/** Type proposé qui donne les mêmes bulletins que cette filière ; `null` si aucun (ex. 2 ans en semestres). */
export function programFormatOf(
  degree: { name: string; cycle?: string | null; periodKind: PeriodKind; periodsPerLevel: number },
  levels: unknown[],
): ProgramFormat | null {
  return (
    PROGRAM_FORMATS.find((format) => {
      const preset = PROGRAM_FORMAT_PRESETS[format];
      return (
        preset.levels.length === levels.length &&
        preset.degree.periodKind === degree.periodKind &&
        preset.degree.periodsPerLevel === degree.periodsPerLevel &&
        (preset.degree.system === 'classic' ||
          `${degree.name} ${degree.cycle ?? ''}`.toLowerCase().includes(format))
      );
    }) ?? null
  );
}

const SMALL_WORDS = new Set([
  'a',
  'au',
  'aux',
  'd',
  'de',
  'des',
  'du',
  'en',
  'et',
  'l',
  'la',
  'le',
  'les',
  'option',
  'pour',
]);

/** Code proposé d'après le nom : « Licence en Biologie Médicale » → LBM. */
export function suggestProgramCode(name: string): string {
  const words = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w && !SMALL_WORDS.has(w.toLowerCase()));
  if (words.length === 0) return '';
  const initials = words.length === 1 ? words[0]!.slice(0, 4) : words.map((w) => w[0]).join('');
  return initials.toUpperCase().slice(0, 12);
}

export const programSetupSchema = z.object({
  name: required(200),
  code: code.max(12, '12 caractères au maximum.'),
  format: z.enum(PROGRAM_FORMATS, { error: 'Choisissez le type de formation.' }),
  /** Année des classes créées ; absente : aucune classe. */
  academicYearId: optionalUuid,
  /** Nombre de classes par niveau (0 : aucune). */
  classesPerLevel: int('Classes par niveau', 0, 10).default(1),
  campusId: optionalUuid,
  capacity: int('Capacité', 1, 5000).nullish(),
});
export type ProgramSetupInput = z.infer<typeof programSetupSchema>;

/** Nouveau type d'une filière existante : diplôme, niveaux et nombre de bulletins suivent. */
export const programFormatSchema = z.object({
  format: z.enum(PROGRAM_FORMATS, { error: 'Choisissez le type de formation.' }),
});
export type ProgramFormatInput = z.infer<typeof programFormatSchema>;

export const PROGRAM_IMPORT_COLUMNS = [
  { key: 'name', header: 'Nom de la filière', required: true },
  { key: 'code', header: 'Code', required: false },
  { key: 'format', header: 'Type de formation', required: true },
  { key: 'classes', header: 'Classes par niveau', required: false },
  { key: 'capacity', header: 'Places par classe', required: false },
] as const;

export const programImportSchema = z.object({
  apply: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  academicYearId: uuidSchema.optional(),
});
export type ProgramImportInput = z.infer<typeof programImportSchema>;

export interface ProgramImportRowDto {
  line: number;
  name: string;
  code: string;
  format: ProgramFormat | null;
  classes: number;
  /** create : sera créée ; exists : déjà enregistrée, ignorée ; error : à corriger. */
  status: 'create' | 'exists' | 'error';
  errors: string[];
}

export interface ProgramImportResultDto {
  applied: boolean;
  created: number;
  classesCreated: number;
  rows: ProgramImportRowDto[];
}

// ─── Catalogue des matières ────────────────────────────────────────────────────

export const subjectSchema = z.object({
  code,
  name: required(200),
  description: optionalText(2000),
  courseTypes: z.array(z.enum(COURSE_TYPES)).max(COURSE_TYPES.length).default([]),
  defaultHours: int('Volume horaire', 0, 2000).nullish(),
  defaultCoefficient: coefficient.nullish(),
  defaultCredits: int('Crédits', 0, 60).nullish(),
});
export const updateSubjectSchema = subjectSchema.partial();
export type SubjectInput = z.infer<typeof subjectSchema>;
export type UpdateSubjectInput = z.infer<typeof updateSubjectSchema>;

export const subjectListQuerySchema = archivableListQuerySchema.extend({
  courseType: z.enum(COURSE_TYPES).optional(),
});
export type SubjectListQuery = z.infer<typeof subjectListQuerySchema>;

// ─── Maquettes ─────────────────────────────────────────────────────────────────

export const curriculumSchema = z.object({
  programId: uuidSchema,
  academicYearId: uuidSchema,
  specializationId: optionalUuid,
  notes: optionalText(2000),
});
export type CurriculumInput = z.infer<typeof curriculumSchema>;
export const updateCurriculumSchema = z.object({ notes: optionalText(2000) });
export type UpdateCurriculumInput = z.infer<typeof updateCurriculumSchema>;

export const duplicateCurriculumSchema = z.object({ academicYearId: uuidSchema });
export type DuplicateCurriculumInput = z.infer<typeof duplicateCurriculumSchema>;

export const curriculumListQuerySchema = listQuerySchema.extend({
  programId: uuidSchema.optional(),
  academicYearId: uuidSchema.optional(),
});
export type CurriculumListQuery = z.infer<typeof curriculumListQuerySchema>;

export const teachingUnitSchema = z.object({
  levelId: uuidSchema,
  periodIndex: int('Période', 1, 12),
  code,
  name: required(200),
  credits: int('Crédits', 0, 120).default(0),
  coefficient: coefficient.default(1),
  isOptional: z.boolean().default(false),
  sortOrder: int('Ordre', 0, 1000).optional(),
});
export const updateTeachingUnitSchema = teachingUnitSchema.partial();
export type TeachingUnitInput = z.infer<typeof teachingUnitSchema>;
export type UpdateTeachingUnitInput = z.infer<typeof updateTeachingUnitSchema>;

const hours = (label: string) => int(label, 0, 2000).default(0);

/** Matière dans une UE : les valeurs absentes sont reprises du catalogue. */
export const curriculumSubjectSchema = z.object({
  subjectId: uuidSchema,
  code: code.optional(),
  name: required(200).optional(),
  coefficient: coefficient.optional(),
  credits: int('Crédits', 0, 60).optional(),
  lectureHours: hours('Heures de CM'),
  tutorialHours: hours('Heures de TD'),
  practicalHours: hours('Heures de TP'),
  otherHours: hours('Autres heures'),
  courseTypes: z.array(z.enum(COURSE_TYPES)).max(COURSE_TYPES.length).optional(),
  isOptional: z.boolean().default(false),
  sortOrder: int('Ordre', 0, 1000).optional(),
});
export const updateCurriculumSubjectSchema = curriculumSubjectSchema
  .omit({ subjectId: true })
  .extend({
    lectureHours: int('Heures de CM', 0, 2000).optional(),
    tutorialHours: int('Heures de TD', 0, 2000).optional(),
    practicalHours: int('Heures de TP', 0, 2000).optional(),
    otherHours: int('Autres heures', 0, 2000).optional(),
    isOptional: z.boolean().optional(),
    teachingUnitId: uuidSchema.optional(),
  });
export type CurriculumSubjectInput = z.infer<typeof curriculumSubjectSchema>;
export type UpdateCurriculumSubjectInput = z.infer<typeof updateCurriculumSubjectSchema>;

// ─── Classes ───────────────────────────────────────────────────────────────────

export const classSchema = z.object({
  academicYearId: uuidSchema,
  programId: uuidSchema,
  levelId: uuidSchema,
  specializationId: optionalUuid,
  campusId: optionalUuid,
  code,
  name: required(150),
  capacity: int('Capacité', 1, 5000).nullish(),
});
export const updateClassSchema = classSchema.omit({ academicYearId: true }).partial();
export type ClassInput = z.infer<typeof classSchema>;
export type UpdateClassInput = z.infer<typeof updateClassSchema>;

export const classListQuerySchema = archivableListQuerySchema.extend({
  academicYearId: uuidSchema.optional(),
  programId: uuidSchema.optional(),
  levelId: uuidSchema.optional(),
  campusId: uuidSchema.optional(),
});
export type ClassListQuery = z.infer<typeof classListQuerySchema>;

// ─── Règles de calcul ──────────────────────────────────────────────────────────

const mark = (label: string) =>
  z.number({ error: `${label} : nombre attendu.` }).min(0, `${label} : positive ou nulle.`);

/** Règle de calcul, format version 1 (voir `GradingConfig` dans @educore/shared). */
export const gradingConfigSchema = z
  .object({
    version: z.literal(1),
    system: z.enum(['lmd', 'classic']),
    scale: z.object({
      max: z.number().positive('Le barème doit être positif.').max(1000),
      decimals: z.number().int().min(0).max(4),
      rounding: z.enum(['half_up', 'truncate', 'none']),
    }),
    assessments: z
      .array(
        z.object({
          key: z
            .string()
            .trim()
            .regex(/^[a-z][a-z0-9_]{0,19}$/, 'Clé : minuscules, chiffres et soulignés.'),
          label: required(60),
          weight: z.number().positive('Le poids doit être positif.').max(1000),
          level: z.enum(['subject', 'unit']).optional(),
        }),
      )
      .min(1, 'Au moins une composante de note.')
      .max(10, '10 composantes au plus.')
      .refine(
        (a) => new Set(a.map((x) => x.key)).size === a.length,
        'Clés de composantes en double.',
      ),
    missingAssessment: z.enum(['zero', 'ignore', 'incomplete']),
    subject: z.object({
      passMark: mark('Seuil de la matière'),
      eliminatoryMark: mark('Note éliminatoire').nullable(),
    }),
    unit: z.object({
      average: z.enum(['coefficient', 'credits']),
      passMark: mark('Seuil de l’UE'),
      compensation: z.boolean(),
    }),
    period: z.object({
      average: z.enum(['coefficient', 'credits']),
      passMark: mark('Seuil de la période'),
      compensation: z.boolean(),
      compensationFloor: mark('Plancher de compensation').nullable(),
    }),
    year: z.object({
      passMark: mark('Seuil annuel'),
      compensation: z.boolean(),
      conditionalCreditsPercent: z.number().int().min(1).max(99).nullable(),
      periodWeight: z.enum(['basis', 'equal']).optional(),
    }),
    capitalizeUnits: z.boolean(),
    retake: z.object({
      policy: z.enum(['best', 'replace', 'capped', 'replace_capped']),
      cap: mark('Plafond du rattrapage').nullable(),
      level: z.enum(['subject', 'unit']).optional(),
    }),
  })
  .superRefine((c, ctx) => {
    const marks: [string, number | null, (string | number)[]][] = [
      ['Seuil de la matière', c.subject.passMark, ['subject', 'passMark']],
      ['Note éliminatoire', c.subject.eliminatoryMark, ['subject', 'eliminatoryMark']],
      ['Seuil de l’UE', c.unit.passMark, ['unit', 'passMark']],
      ['Seuil de la période', c.period.passMark, ['period', 'passMark']],
      ['Plancher de compensation', c.period.compensationFloor, ['period', 'compensationFloor']],
      ['Seuil annuel', c.year.passMark, ['year', 'passMark']],
      ['Plafond du rattrapage', c.retake.cap, ['retake', 'cap']],
    ];
    for (const [label, value, path] of marks) {
      if (value !== null && value > c.scale.max) {
        ctx.addIssue({
          code: 'custom',
          path,
          message: `${label} : au plus ${c.scale.max} (le barème).`,
        });
      }
    }
    if (
      (c.retake.policy === 'capped' || c.retake.policy === 'replace_capped') &&
      c.retake.cap === null
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['retake', 'cap'],
        message: 'Indiquez le plafond du rattrapage.',
      });
    }
  }) satisfies z.ZodType<GradingConfig>;

export const gradingRuleSchema = z
  .object({
    scope: z.enum(GRADING_SCOPES),
    degreeId: optionalUuid,
    programId: optionalUuid,
    academicYearId: optionalUuid,
    name: required(150),
    config: gradingConfigSchema,
    changeNote: optionalText(500),
  })
  .superRefine((r, ctx) => {
    if (r.scope === 'degree' && !r.degreeId)
      ctx.addIssue({ code: 'custom', path: ['degreeId'], message: 'Choisissez le diplôme.' });
    if (r.scope === 'program' && !r.programId)
      ctx.addIssue({ code: 'custom', path: ['programId'], message: 'Choisissez la formation.' });
  });
export type GradingRuleInput = z.infer<typeof gradingRuleSchema>;

export const gradingRuleListQuerySchema = z.object({
  degreeId: uuidSchema.optional(),
  programId: uuidSchema.optional(),
});
export type GradingRuleListQuery = z.infer<typeof gradingRuleListQuerySchema>;

export const resolveGradingRuleQuerySchema = z.object({
  programId: uuidSchema,
  academicYearId: uuidSchema.optional(),
});
export type ResolveGradingRuleQuery = z.infer<typeof resolveGradingRuleQuerySchema>;

const markValue = z.union([z.number(), z.string().trim().max(10), z.literal('ABS'), z.null()]);

/** Simulation : structure fictive (ou tirée d'une maquette) et notes fictives ; rien n'est enregistré. */
export const gradingSimulationSchema = z.object({
  config: gradingConfigSchema,
  periods: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        label: z.string().min(1).max(120),
        units: z
          .array(
            z.object({
              id: z.string().min(1).max(64),
              label: z.string().min(1).max(200),
              credits: z.number().int().min(0).max(120),
              coefficient: z.number().positive().max(999),
              capitalizedAverage: z.union([z.number(), z.string(), z.null()]).optional(),
              subjects: z
                .array(
                  z.object({
                    id: z.string().min(1).max(64),
                    label: z.string().min(1).max(200),
                    coefficient: z.number().positive().max(999),
                    credits: z.number().int().min(0).max(60),
                  }),
                )
                .max(40),
            }),
          )
          .max(40),
      }),
    )
    .min(1, 'Au moins une période.')
    .max(12),
  marks: z.record(z.string(), z.record(z.string(), markValue)),
  retakeMarks: z.record(z.string(), markValue).optional(),
});
export type GradingSimulationInput = z.infer<typeof gradingSimulationSchema>;

// ─── Réponses ──────────────────────────────────────────────────────────────────

export interface DegreeDto {
  id: string;
  code: string;
  name: string;
  cycle: string | null;
  system: DegreeSystem;
  periodKind: PeriodKind;
  periodsPerLevel: number;
  description: string | null;
  archivedAt: string | null;
  programCount: number;
}

export interface LevelDto {
  id: string;
  programId: string;
  code: string;
  name: string;
  rank: number;
}

export interface SpecializationDto {
  id: string;
  programId: string;
  code: string;
  name: string;
  archivedAt: string | null;
}

export interface ProgramDto {
  id: string;
  degreeId: string;
  degreeName: string;
  departmentId: string | null;
  departmentName: string | null;
  code: string;
  name: string;
  type: ProgramType;
  description: string | null;
  accreditation: string | null;
  archivedAt: string | null;
  levelCount: number;
}

export interface ProgramDetail extends ProgramDto {
  degree: Pick<DegreeDto, 'id' | 'name' | 'system' | 'periodKind' | 'periodsPerLevel'>;
  levels: LevelDto[];
  specializations: SpecializationDto[];
}

export interface AcademicTreeDegree extends DegreeDto {
  programs: (ProgramDto & { levels: LevelDto[] })[];
}

export interface SubjectDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  courseTypes: CourseType[];
  defaultHours: number | null;
  defaultCoefficient: number | null;
  defaultCredits: number | null;
  archivedAt: string | null;
  usageCount: number;
}

export interface CurriculumSubjectDto {
  id: string;
  teachingUnitId: string;
  subjectId: string;
  code: string;
  name: string;
  coefficient: number;
  credits: number;
  lectureHours: number;
  tutorialHours: number;
  practicalHours: number;
  otherHours: number;
  totalHours: number;
  courseTypes: CourseType[];
  isOptional: boolean;
  sortOrder: number;
}

export interface TeachingUnitDto {
  id: string;
  levelId: string;
  periodIndex: number;
  code: string;
  name: string;
  credits: number;
  coefficient: number;
  isOptional: boolean;
  sortOrder: number;
  subjects: CurriculumSubjectDto[];
  /** Somme des crédits des matières (contrôle de cohérence avec les crédits de l'UE). */
  subjectCredits: number;
}

export interface CurriculumSummary {
  id: string;
  programId: string;
  programName: string;
  academicYearId: string;
  academicYearName: string;
  specializationId: string | null;
  specializationName: string | null;
  copiedFromId: string | null;
  notes: string | null;
  unitCount: number;
  subjectCount: number;
  totalCredits: number;
  /** Année clôturée : maquette en lecture seule. */
  readOnly: boolean;
}

export interface CurriculumPeriodDto {
  index: number;
  label: string;
  credits: number;
  hours: number;
  units: TeachingUnitDto[];
}

export interface CurriculumDetail extends CurriculumSummary {
  periodKind: PeriodKind;
  periodsPerLevel: number;
  system: DegreeSystem;
  levels: (LevelDto & { credits: number; periods: CurriculumPeriodDto[] })[];
}

export interface ClassDto {
  id: string;
  academicYearId: string;
  academicYearName: string;
  programId: string;
  programName: string;
  levelId: string;
  levelName: string;
  specializationId: string | null;
  specializationName: string | null;
  campusId: string | null;
  campusName: string | null;
  code: string;
  name: string;
  capacity: number | null;
  archivedAt: string | null;
}

export interface GradingRuleDto {
  id: string;
  scope: GradingScope;
  degreeId: string | null;
  degreeName: string | null;
  programId: string | null;
  programName: string | null;
  academicYearId: string | null;
  academicYearName: string | null;
  name: string;
  version: number;
  config: GradingConfig;
  changeNote: string | null;
  supersededAt: string | null;
  createdAt: string;
  createdByName: string | null;
}

export interface GradingRuleDetail extends GradingRuleDto {
  history: GradingRuleDto[];
}

export interface ResolvedGradingRule {
  rule: GradingRuleDto | null;
  /** Portée retenue, en français (ex. « Formation, année 2026-2027 »). */
  source: string | null;
}

export interface GradingPresetDto {
  key: string;
  label: string;
  description: string;
  config: GradingConfig;
}

export type GradingSimulationResult = GradingResult;
export type GradingStructure = GradingPeriod[];

// ─── Intitulés des maquettes d'une formation (D-102) ─────────────────────────

/** Dépôt du fichier « code → intitulé » : `apply` = "true" enregistre, sinon simple aperçu. */
export const curriculumLabelsImportSchema = z.object({
  apply: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});
export type CurriculumLabelsImportInput = z.infer<typeof curriculumLabelsImportSchema>;

export interface CurriculumLabelChangeDto {
  kind: 'unit' | 'subject';
  code: string;
  level: string;
  periodIndex: number;
  before: string;
  after: string;
  /** UE dont le code change aussi (colonne « Nouveau code »). */
  codeAfter: string | null;
  /** Nombre de maquettes (années) où ce code reçoit ce nouvel intitulé. */
  occurrences: number;
}

export interface CurriculumLabelsResultDto {
  applied: boolean;
  changes: CurriculumLabelChangeDto[];
  /** Fiches du catalogue des matières renommées (celles qui ne portaient que leur code). */
  catalogueRenamed: number;
  /** Codes déjà au bon intitulé. */
  unchanged: number;
  /** Codes du fichier absents des maquettes de la formation. */
  unknownCodes: string[];
  /** UE et matières de la formation encore sans intitulé après l'opération. */
  stillUnnamed: number;
}
