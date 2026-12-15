import type { GradingResult, PeriodResult } from '@educore/shared';
import type {
  DeliberationDecision,
  DeliberationKind,
  DeliberationSession,
} from '@educore/validation';

/**
 * Règles pures des délibérations (module 13) : décision proposée à partir du résultat du moteur, mention, cas
 * limites, rangs et statistiques de la classe. Aucun seuil n'est écrit ici : tout vient de la règle de calcul
 * (module 04) et des réglages des délibérations de l'établissement.
 */

export interface MentionRule {
  label: string;
  minAverage: number;
}

/** Partie du résultat du moteur qui fait l'objet de la délibération : une période, ou l'année. */
export interface Judged {
  average: number | null;
  credits: number;
  creditsEarned: number;
  /** Statut de période (validated, compensated, failed, incomplete) ou décision d'année du moteur. */
  engineStatus: string;
  periods: PeriodResult[];
}

export function judged(result: GradingResult, kind: DeliberationKind): Judged {
  if (kind === 'period') {
    const p = result.periods[0];
    return {
      average: p?.average ?? null,
      credits: p?.credits ?? 0,
      creditsEarned: p?.creditsEarned ?? 0,
      engineStatus: p?.status ?? 'incomplete',
      periods: result.periods,
    };
  }
  return {
    average: result.average,
    credits: result.credits,
    creditsEarned: result.creditsEarned,
    engineStatus: result.decision,
    periods: result.periods,
  };
}

/**
 * Décision proposée au jury (PRD §8.5) :
 *  - période : validée ou compensée → admis ; échec → rattrapage (session normale, rattrapage organisé) sinon
 *    ajourné ;
 *  - année : admis ; passage avec dettes → validation conditionnelle, sauf au dernier niveau de la formation (pas
 *    de niveau suivant) où il faut tout valider : redoublement ; redoublement → rattrapage (session normale,
 *    rattrapage organisé) sinon redoublement ;
 *  - notes incomplètes → en attente.
 */
export function proposeDecision(
  kind: DeliberationKind,
  session: DeliberationSession,
  engineStatus: string,
  retakeEnabled: boolean,
  finalLevel = false,
): DeliberationDecision {
  const retake = session === 'normal' && retakeEnabled;
  if (kind === 'period') {
    if (engineStatus === 'validated' || engineStatus === 'compensated') return 'admitted';
    if (engineStatus === 'failed') return retake ? 'retake' : 'adjourned';
    return 'pending';
  }
  if (engineStatus === 'admitted') return 'admitted';
  if (engineStatus === 'admitted_with_debts' && !finalLevel) return 'conditional';
  if (engineStatus === 'repeat' || engineStatus === 'admitted_with_debts') {
    return retake ? 'retake' : 'repeat';
  }
  return 'pending';
}

/** Mention d'un admis : la plus haute dont le seuil est atteint (aucune si la liste est vide). */
export function mentionFor(
  average: number | null,
  decision: DeliberationDecision,
  mentions: readonly MentionRule[],
): string | null {
  if (average === null || decision !== 'admitted') return null;
  let best: MentionRule | null = null;
  for (const m of mentions) {
    if (average >= m.minAverage && (!best || m.minAverage > best.minAverage)) best = m;
  }
  return best?.label ?? null;
}

/** Cas limite : moyenne juste sous le seuil (dans la marge), ou une UE non acquise juste sous son seuil. */
export function isBorderline(
  average: number | null,
  passMark: number,
  margin: number,
  units: readonly { average: number | null; status: string }[],
  unitPassMark: number,
): boolean {
  if (margin <= 0) return false;
  const near = (value: number | null, mark: number) =>
    value !== null && value < mark && value >= mark - margin;
  return (
    near(average, passMark) ||
    units.some(
      (u) => (u.status === 'failed' || u.status === 'incomplete') && near(u.average, unitPassMark),
    )
  );
}

/** Rang (classement « olympique » : 1, 2, 2, 4) ; sans moyenne, pas de rang. */
export function ranks<K>(items: readonly { key: K; value: number | null }[]): Map<K, number> {
  const sorted = items
    .filter((i): i is { key: K; value: number } => i.value !== null)
    .sort((a, b) => b.value - a.value);
  const out = new Map<K, number>();
  sorted.forEach((item, i) => {
    const previous = sorted[i - 1];
    out.set(item.key, previous && previous.value === item.value ? out.get(previous.key)! : i + 1);
  });
  return out;
}

/** Effectif, moyenne, minimum et maximum (moyenne arrondie à 2 décimales). */
export function classStats(values: readonly (number | null)[]): {
  headcount: number;
  average: number | null;
  min: number | null;
  max: number | null;
} {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0)
    return { headcount: values.length, average: null, min: null, max: null };
  const sum = present.reduce((a, b) => a + b, 0);
  return {
    headcount: values.length,
    average: Math.round((sum / present.length) * 100) / 100,
    min: Math.min(...present),
    max: Math.max(...present),
  };
}

/** Moyenne finale avec les points de jury, plafonnée à la note maximale. */
export function withJuryPoints(
  average: number | null,
  points: number | null,
  max: number,
): number | null {
  if (average === null) return null;
  if (!points) return average;
  return Math.min(max, Math.round((average + points) * 1000) / 1000);
}
