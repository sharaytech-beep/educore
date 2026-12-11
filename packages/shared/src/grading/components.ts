import { computeResults } from './engine';
import { Rational, weightedMean } from './rational';
import type { GradingConfig, MarkValue, SubjectResult } from './types';

/**
 * Du détail des évaluations (module 12) aux notes de composantes attendues par le moteur.
 * Aucune règle de calcul ici n'est propre à un établissement : la conversion de barème est une proportion, la
 * moyenne des évaluations d'une même composante est pondérée par leurs coefficients, et tout le reste (poids des
 * composantes, note manquante, rattrapage, arrondi, seuil) est lu dans la règle (`GradingConfig`).
 */

export type ScaleSpec =
  | { kind: 'numeric'; max: number | string }
  | { kind: 'levels'; levels: readonly { code: string; ratio: number | null }[] };

export interface GradeEntry {
  state: 'graded' | 'absent' | 'exempt';
  value?: number | string | null;
  levelCode?: string | null;
}

export interface AssessmentMarks {
  /** Clé de composante de la règle (cc, exam…). Ignorée pour une évaluation de rattrapage. */
  component: string;
  coefficient: number | string;
  scale: ScaleSpec;
  /** Évaluation d'une session de rattrapage. */
  retake: boolean;
  /** Note de l'étudiant (absente : non saisie). */
  grade: GradeEntry | undefined;
}

/** Valeur ramenée sur le barème de la règle : nombre, 'ABS' (absent, compte 0) ou null (non comptée). */
export function toRuleScale(
  scale: ScaleSpec,
  grade: GradeEntry | undefined,
  ruleMax: number,
): Rational | 'ABS' | null {
  if (!grade) return null;
  if (grade.state === 'absent') return 'ABS';
  if (grade.state === 'exempt') return null;
  const target = Rational.parse(ruleMax);
  if (scale.kind === 'numeric') {
    if (grade.value === null || grade.value === undefined) return null;
    return Rational.parse(grade.value).mul(target).div(Rational.parse(scale.max));
  }
  const level = scale.levels.find((l) => l.code === grade.levelCode);
  if (!level || level.ratio === null) return null;
  return Rational.parse(level.ratio).mul(target);
}

function mean(items: AssessmentMarks[], ruleMax: number): MarkValue {
  const counted: { value: Rational; weight: Rational }[] = [];
  let absences = 0;
  for (const a of items) {
    const v = toRuleScale(a.scale, a.grade, ruleMax);
    if (v === null) continue;
    if (v === 'ABS') absences += 1;
    counted.push({ value: v === 'ABS' ? Rational.ZERO : v, weight: Rational.parse(a.coefficient) });
  }
  if (counted.length === 0) return null;
  if (absences === counted.length) return 'ABS';
  return weightedMean(counted)!.toFixed(6);
}

/** Notes de composantes (première session) et note de rattrapage d'un étudiant dans une matière. */
export function componentMarks(
  config: GradingConfig,
  assessments: readonly AssessmentMarks[],
): { marks: Record<string, MarkValue>; retake: MarkValue } {
  const max = config.scale.max;
  const marks: Record<string, MarkValue> = {};
  for (const c of config.assessments) {
    marks[c.key] = mean(
      assessments.filter((a) => !a.retake && a.component === c.key),
      max,
    );
  }
  return {
    marks,
    retake: mean(
      assessments.filter((a) => a.retake),
      max,
    ),
  };
}

/** Moyenne et statut d'une matière, calculés par le moteur à partir des évaluations. */
export function subjectAverage(
  config: GradingConfig,
  subject: { id: string; label: string; coefficient: number; credits: number },
  assessments: readonly AssessmentMarks[],
): { result: SubjectResult; marks: Record<string, MarkValue>; retake: MarkValue } {
  const { marks, retake } = componentMarks(config, assessments);
  const res = computeResults(config, {
    periods: [
      {
        id: 'p',
        label: 'Période',
        units: [
          {
            id: 'u',
            label: 'Unité',
            credits: subject.credits,
            coefficient: 1,
            subjects: [subject],
          },
        ],
      },
    ],
    marks: { [subject.id]: marks },
    retakeMarks: retake === null ? {} : { [subject.id]: retake },
  });
  return { result: res.periods[0]!.units[0]!.subjects[0]!, marks, retake };
}
