import { Rational, weightedMean } from './rational';
import type {
  GradingConfig,
  GradingInput,
  GradingPeriod,
  GradingResult,
  GradingSubject,
  GradingUnit,
  MarkValue,
  UnitComponentResult,
  PeriodResult,
  PeriodStatus,
  SubjectResult,
  UnitResult,
  UnitStatus,
  WeightBasis,
  YearDecision,
} from './types';

/** Note invalide (hors barème, texte illisible) : le message est affichable tel quel. */
export class GradingInputError extends Error {
  constructor(
    message: string,
    readonly subjectId: string,
  ) {
    super(message);
    this.name = 'GradingInputError';
  }
}

interface SubjectCalc {
  result: SubjectResult;
  value: Rational | null;
  subject: GradingSubject;
  /** Notes des composantes de matière (null : non saisie). */
  marks: Map<string, Rational | null>;
}

interface UnitCalc {
  result: UnitResult;
  value: Rational | null;
  unit: GradingUnit;
  subjects: SubjectCalc[];
  eliminatory: boolean;
}

interface PeriodCalc {
  result: PeriodResult;
  value: Rational | null;
  weight: Rational;
  units: UnitCalc[];
}

const EARNING: ReadonlySet<UnitStatus> = new Set(['validated', 'compensated', 'capitalized']);
const ACQUIRED: ReadonlySet<UnitStatus> = new Set(['validated', 'capitalized']);

/**
 * Calcule les résultats d'une année (ou d'un parcours) selon une règle paramétrée.
 * Fonction pure : mêmes entrées, même résultat ; aucune règle n'est codée en dur hors de `config`.
 * Réutilisée par le simulateur (module 04) et par les délibérations (module 13).
 */
export function computeResults(config: GradingConfig, input: GradingInput): GradingResult {
  return new Calculator(config, input).run();
}

class Calculator {
  private readonly notes: string[] = [];
  private readonly max: Rational;
  /** Composantes notées dans chaque matière. */
  private readonly subjectComponents: GradingConfig['assessments'];
  /** Composantes notées une fois par UE. */
  private readonly unitComponents: GradingConfig['assessments'];
  private readonly unitRetake: boolean;
  /** Mode « UE » : composantes ou rattrapage d'UE ; la moyenne de l'UE est calculée par composante. */
  private readonly unitMode: boolean;

  constructor(
    private readonly config: GradingConfig,
    private readonly input: GradingInput,
  ) {
    this.max = Rational.parse(config.scale.max);
    this.subjectComponents = config.assessments.filter((a) => (a.level ?? 'subject') === 'subject');
    this.unitComponents = config.assessments.filter((a) => a.level === 'unit');
    this.unitRetake = config.retake.level === 'unit';
    this.unitMode = this.unitComponents.length > 0 || this.unitRetake;
  }

  run(): GradingResult {
    const periods = this.input.periods.map((p) => this.period(p));
    if (this.config.system === 'lmd') this.yearCompensation(periods);

    const average = this.yearAverage(periods);
    const credits = sum(periods.map((p) => p.result.credits));
    let creditsEarned = sum(periods.map((p) => p.result.creditsEarned));
    const incomplete =
      periods.length === 0 || periods.some((p) => p.result.status === 'incomplete');

    let decision: YearDecision;
    if (incomplete) {
      decision = 'incomplete';
      this.notes.push('Résultat incomplet : des notes manquent.');
    } else if (this.config.system === 'lmd') {
      decision = this.lmdDecision(credits, creditsEarned);
    } else {
      decision = this.classicDecision(periods, average);
      if (decision === 'admitted') {
        creditsEarned = credits;
        for (const p of periods) this.grantAll(p);
      }
    }

    return {
      system: this.config.system,
      average: this.out(average),
      credits,
      creditsEarned,
      decision,
      periods: periods.map((p) => p.result),
      notes: this.notes,
    };
  }

  // ─── Matière ───

  private subject(subject: GradingSubject): SubjectCalc {
    const marks = this.input.marks[subject.id] ?? {};
    const parts: { value: Rational; weight: Rational }[] = [];
    const componentMarks = new Map<string, Rational | null>();
    let missing = 0;
    for (const assessment of this.subjectComponents) {
      const mark = this.mark(marks[assessment.key], subject);
      componentMarks.set(assessment.key, mark);
      const weight = Rational.parse(assessment.weight);
      if (mark === null) {
        missing += 1;
        if (this.config.missingAssessment === 'zero') parts.push({ value: Rational.ZERO, weight });
      } else {
        parts.push({ value: mark, weight });
      }
    }
    const allMissing = missing === this.subjectComponents.length;
    const firstSession =
      allMissing || (missing > 0 && this.config.missingAssessment === 'incomplete')
        ? null
        : this.round(weightedMean(parts));

    const retakeMark = this.unitRetake
      ? null
      : this.mark(this.input.retakeMarks?.[subject.id], subject);
    const value = retakeMark === null ? firstSession : this.applyRetake(firstSession, retakeMark);

    const eliminatoryMark = this.config.subject.eliminatoryMark;
    const eliminatory =
      value !== null && eliminatoryMark !== null && value.lt(Rational.parse(eliminatoryMark));
    if (eliminatory) {
      this.notes.push(
        `${subject.label} : ${fmt(value, this.config)} est sous la note éliminatoire (${eliminatoryMark}).`,
      );
    }
    const status =
      value === null
        ? 'incomplete'
        : value.gte(Rational.parse(this.config.subject.passMark))
          ? 'validated'
          : 'failed';

    return {
      subject,
      value,
      marks: componentMarks,
      result: {
        id: subject.id,
        label: subject.label,
        average: this.out(value),
        firstSessionAverage: this.out(firstSession),
        retakeApplied: retakeMark !== null,
        eliminatory,
        status,
        marks: Object.fromEntries(
          [...componentMarks].map(([key, mark]) => [key, mark === null ? null : this.out(mark)]),
        ),
      },
    };
  }

  private applyRetake(first: Rational | null, retake: Rational): Rational {
    const { policy, cap } = this.config.retake;
    if (policy === 'replace') return retake;
    const capped = cap !== null && (policy === 'capped' || policy === 'replace_capped');
    const counted = capped ? min(retake, Rational.parse(cap)) : retake;
    if (policy === 'replace_capped') return counted;
    return first === null ? counted : max(first, counted);
  }

  private mark(
    value: MarkValue | undefined,
    subject: { id: string; label: string },
  ): Rational | null {
    if (value === null || value === undefined || value === '') return null;
    if (value === 'ABS') return Rational.ZERO;
    let parsed: Rational;
    try {
      parsed = Rational.parse(value);
    } catch {
      throw new GradingInputError(
        `${subject.label} : « ${String(value)} » n'est pas une note.`,
        subject.id,
      );
    }
    if (parsed.lt(Rational.ZERO) || this.max.lt(parsed)) {
      throw new GradingInputError(
        `${subject.label} : la note doit être comprise entre 0 et ${this.config.scale.max}.`,
        subject.id,
      );
    }
    return parsed;
  }

  // ─── Unité d'enseignement ───

  private unit(unit: GradingUnit): UnitCalc {
    const subjects = unit.subjects.map((s) => this.subject(s));
    const eliminatory = subjects.some((s) => s.result.eliminatory);
    const base = {
      id: unit.id,
      label: unit.label,
      credits: unit.credits,
      subjects: subjects.map((s) => s.result),
      firstSessionAverage: null as number | null,
      retakeMark: null as number | null,
      retakeApplied: false,
      components: null as UnitComponentResult[] | null,
    };

    if (unit.capitalizedAverage !== undefined && unit.capitalizedAverage !== null) {
      const value = Rational.parse(unit.capitalizedAverage);
      this.notes.push(`${unit.label} : UE capitalisée, acquise d'une année précédente.`);
      return {
        unit,
        subjects,
        eliminatory: false,
        value,
        result: {
          ...base,
          average: this.out(value),
          creditsEarned: unit.credits,
          status: 'capitalized',
        },
      };
    }

    if (this.unitMode) return this.unitByComponents(unit, subjects, eliminatory, base);

    const value = subjects.some((s) => s.value === null)
      ? null
      : this.round(
          weightedMean(
            subjects.map((s) => ({
              value: s.value as Rational,
              weight: weightOf(s.subject, this.config.unit.average),
            })),
          ),
        );
    base.firstSessionAverage = this.out(value);

    let status: UnitStatus;
    if (value === null) status = 'incomplete';
    else if (this.config.unit.compensation)
      status =
        value.gte(Rational.parse(this.config.unit.passMark)) && !eliminatory
          ? 'validated'
          : 'failed';
    else status = subjects.every((s) => s.result.status === 'validated') ? 'validated' : 'failed';

    return {
      unit,
      subjects,
      eliminatory,
      value,
      result: {
        ...base,
        average: this.out(value),
        creditsEarned: status === 'validated' ? unit.credits : 0,
        status,
      },
    };
  }

  /**
   * UE en mode « composantes » : part des matières (moyenne des matières, sur les composantes de matière) et
   * composantes d'UE, chacune avec son poids ; puis rattrapage d'UE éventuel.
   */
  private unitByComponents(
    unit: GradingUnit,
    subjects: SubjectCalc[],
    eliminatory: boolean,
    base: Omit<UnitResult, 'average' | 'creditsEarned' | 'status'>,
  ): UnitCalc {
    const basis = this.config.unit.average;
    const policy = this.config.missingAssessment;
    const totalWeight = this.config.assessments.reduce(
      (acc, a) => acc.add(Rational.parse(a.weight)),
      Rational.ZERO,
    );
    const parts: { value: Rational; weight: Rational }[] = [];
    let incomplete = false;
    const take = (mark: Rational | null, weight: Rational) => {
      if (mark !== null) parts.push({ value: mark, weight });
      else if (policy === 'zero') parts.push({ value: Rational.ZERO, weight });
      else if (policy === 'incomplete') incomplete = true;
    };
    const meanOf = (items: { value: Rational | null; subject: GradingSubject }[]) => {
      const present = items.filter((i) => i.value !== null);
      if (present.length === 0) return null;
      if (present.length < items.length && policy !== 'ignore') return null;
      return this.round(
        weightedMean(
          present.map((i) => ({ value: i.value as Rational, weight: weightOf(i.subject, basis) })),
        ),
      );
    };

    const components: UnitComponentResult[] = [];
    const share = (weight: number) =>
      totalWeight.isZero()
        ? 0
        : Rational.parse(weight).mul(Rational.parse(100)).div(totalWeight).toNumber();
    const weighted = (mark: Rational | null, weight: number) =>
      mark === null || totalWeight.isZero()
        ? null
        : this.out(this.round(mark.mul(Rational.parse(weight)).div(totalWeight)));

    // Part des matières : moyenne des matières (chacune sur ses composantes de matière).
    if (this.subjectComponents.length > 0 && subjects.length > 0) {
      const blockWeight = this.subjectComponents.reduce(
        (acc, a) => acc.add(Rational.parse(a.weight)),
        Rational.ZERO,
      );
      take(meanOf(subjects.map((s) => ({ value: s.value, subject: s.subject }))), blockWeight);
      for (const a of this.subjectComponents) {
        const mark = meanOf(
          subjects.map((s) => ({ value: s.marks.get(a.key) ?? null, subject: s.subject })),
        );
        components.push({
          key: a.key,
          label: a.label,
          level: 'subject',
          share: share(a.weight),
          mark: this.out(mark),
          weighted: weighted(mark, a.weight),
        });
      }
    }
    const unitMarks = this.input.unitMarks?.[unit.id] ?? {};
    for (const a of this.unitComponents) {
      const mark = this.mark(unitMarks[a.key], unit);
      take(mark, Rational.parse(a.weight));
      components.push({
        key: a.key,
        label: a.label,
        level: 'unit',
        share: share(a.weight),
        mark: this.out(mark),
        weighted: weighted(mark, a.weight),
      });
    }

    const firstSession = incomplete || parts.length === 0 ? null : this.round(weightedMean(parts));
    const retakeMark = this.unitRetake
      ? this.mark(this.input.unitRetakeMarks?.[unit.id], unit)
      : null;
    const value =
      retakeMark === null ? firstSession : this.round(this.applyRetake(firstSession, retakeMark));

    let status: UnitStatus;
    const pass = Rational.parse(this.config.unit.passMark);
    if (value === null) status = 'incomplete';
    else if (this.config.unit.compensation || this.subjectComponents.length === 0)
      status = value.gte(pass) && !eliminatory ? 'validated' : 'failed';
    else
      status =
        value.gte(pass) && subjects.every((s) => s.result.status === 'validated')
          ? 'validated'
          : 'failed';

    return {
      unit,
      subjects,
      eliminatory,
      value,
      result: {
        ...base,
        average: this.out(value),
        firstSessionAverage: this.out(firstSession),
        retakeMark: this.out(retakeMark),
        retakeApplied: retakeMark !== null,
        components,
        creditsEarned: status === 'validated' ? unit.credits : 0,
        status,
      },
    };
  }

  // ─── Période (semestre, trimestre) ───

  private period(period: GradingPeriod): PeriodCalc {
    const units = period.units.map((u) => this.unit(u));
    const credits = sum(period.units.map((u) => u.credits));
    const basis = this.config.period.average;

    let value: Rational | null;
    let weight: Rational;
    if (this.config.system === 'lmd' || this.unitMode) {
      value = units.some((u) => u.value === null)
        ? null
        : this.round(
            weightedMean(
              units.map((u) => ({ value: u.value as Rational, weight: unitWeight(u.unit, basis) })),
            ),
          );
      weight = units.reduce((acc, u) => acc.add(unitWeight(u.unit, basis)), Rational.ZERO);
    } else {
      const subjects = units.flatMap((u) => u.subjects);
      value = subjects.some((s) => s.value === null)
        ? null
        : this.round(
            weightedMean(
              subjects.map((s) => ({
                value: s.value as Rational,
                weight: weightOf(s.subject, basis),
              })),
            ),
          );
      weight = subjects.reduce((acc, s) => acc.add(weightOf(s.subject, basis)), Rational.ZERO);
    }

    const calc: PeriodCalc = {
      units,
      value,
      weight,
      result: {
        id: period.id,
        label: period.label,
        average: this.out(value),
        credits,
        creditsEarned: 0,
        status: 'incomplete',
        units: units.map((u) => u.result),
      },
    };

    if (this.config.system === 'lmd') {
      if (
        value !== null &&
        this.config.period.compensation &&
        value.gte(Rational.parse(this.config.period.passMark))
      ) {
        this.compensate(calc, `moyenne de ${period.label} ${fmt(value, this.config)}`);
      }
      this.settleLmdPeriod(calc);
    } else {
      const eliminatory = units.some((u) => u.eliminatory);
      calc.result.status =
        value === null
          ? 'incomplete'
          : value.gte(Rational.parse(this.config.period.passMark)) && !eliminatory
            ? 'validated'
            : 'failed';
      if (calc.result.status === 'validated') this.grantAll(calc);
    }
    return calc;
  }

  /** UE non acquises d'une période compensées (pas de note éliminatoire, plancher respecté). */
  private compensate(period: PeriodCalc, reason: string): void {
    const floor = this.config.period.compensationFloor;
    for (const u of period.units) {
      if (u.result.status !== 'failed' || u.value === null) continue;
      if (u.eliminatory) continue;
      if (floor !== null && u.value.lt(Rational.parse(floor))) {
        this.notes.push(
          `${u.result.label} : ${fmt(u.value, this.config)} sous le plancher de compensation (${floor}), non compensée.`,
        );
        continue;
      }
      u.result.status = 'compensated';
      u.result.creditsEarned = u.result.credits;
      this.notes.push(`${u.result.label} : compensée (${reason}).`);
    }
  }

  private settleLmdPeriod(period: PeriodCalc): void {
    const statuses = period.units.map((u) => u.result.status);
    period.result.creditsEarned = sum(
      period.units.filter((u) => EARNING.has(u.result.status)).map((u) => u.result.credits),
    );
    period.result.status = settleStatus(statuses);
  }

  private grantAll(period: PeriodCalc): void {
    for (const u of period.units) {
      if (u.result.status !== 'capitalized') u.result.creditsEarned = u.result.credits;
    }
    period.result.creditsEarned = period.result.credits;
  }

  // ─── Année ───

  private yearCompensation(periods: PeriodCalc[]): void {
    if (!this.config.year.compensation || periods.some((p) => p.value === null)) return;
    const average = this.yearAverage(periods);
    if (average === null || average.lt(Rational.parse(this.config.year.passMark))) return;
    for (const p of periods) {
      if (p.result.status !== 'failed') continue;
      this.compensate(p, `moyenne annuelle ${fmt(average, this.config)}`);
      this.settleLmdPeriod(p);
    }
  }

  private lmdDecision(credits: number, earned: number): YearDecision {
    if (earned >= credits) return 'admitted';
    const percent = this.config.year.conditionalCreditsPercent;
    if (percent !== null && earned * 100 >= percent * credits) {
      this.notes.push(
        `Passage avec dettes : ${earned} crédits sur ${credits} (minimum ${percent} %).`,
      );
      return 'admitted_with_debts';
    }
    return 'repeat';
  }

  private classicDecision(periods: PeriodCalc[], average: Rational | null): YearDecision {
    if (this.config.year.compensation) {
      const eliminatory = periods.some((p) => p.units.some((u) => u.eliminatory));
      return average !== null &&
        average.gte(Rational.parse(this.config.year.passMark)) &&
        !eliminatory
        ? 'admitted'
        : 'repeat';
    }
    return periods.every((p) => p.result.status === 'validated') ? 'admitted' : 'repeat';
  }

  // ─── Outils ───

  /** Moyenne annuelle : périodes pondérées selon la règle, ou à égalité (`year.periodWeight`). */
  private yearAverage(periods: PeriodCalc[]): Rational | null {
    const equal = this.config.year.periodWeight === 'equal';
    return this.mean(
      periods.map((p) => ({ value: p.value, weight: equal ? Rational.parse(1) : p.weight })),
    );
  }

  private mean(items: { value: Rational | null; weight: Rational }[]): Rational | null {
    if (items.length === 0 || items.some((i) => i.value === null)) return null;
    return this.round(weightedMean(items as { value: Rational; weight: Rational }[]));
  }

  private round(value: Rational | null): Rational | null {
    if (value === null || this.config.scale.rounding === 'none') return value;
    return value.round(this.config.scale.decimals, this.config.scale.rounding);
  }

  private out(value: Rational | null): number | null {
    if (value === null) return null;
    return this.config.scale.rounding === 'none'
      ? value.round(Math.max(this.config.scale.decimals, 6), 'truncate').toNumber()
      : value.toNumber();
  }
}

function settleStatus(statuses: UnitStatus[]): PeriodStatus {
  if (statuses.some((s) => s === 'incomplete')) return 'incomplete';
  if (statuses.every((s) => ACQUIRED.has(s))) return 'validated';
  if (statuses.every((s) => EARNING.has(s))) return 'compensated';
  return 'failed';
}

function weightOf(subject: GradingSubject, basis: WeightBasis): Rational {
  return Rational.parse(basis === 'credits' ? subject.credits : subject.coefficient);
}

function unitWeight(unit: GradingUnit, basis: WeightBasis): Rational {
  return Rational.parse(basis === 'credits' ? unit.credits : unit.coefficient);
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

function min(a: Rational, b: Rational): Rational {
  return a.lt(b) ? a : b;
}

function max(a: Rational, b: Rational): Rational {
  return a.lt(b) ? b : a;
}

/** 10,25 (virgule décimale, décimales de la règle). */
function fmt(value: Rational, config: GradingConfig): string {
  return value.toFixed(config.scale.decimals).replace('.', ',');
}
