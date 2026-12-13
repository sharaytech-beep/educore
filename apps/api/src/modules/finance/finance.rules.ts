/**
 * Règles de calcul du module 14, sans accès à la base (testées unitairement). Tous les montants sont des BigInt
 * en FCFA : aucun arrondi ne perd ni ne crée de franc, la somme des parts égale toujours le total.
 */

export const FULL_SHARE = 10_000;

/**
 * Répartit `total` selon des parts en points de base (total 10 000) ; le reste de la division va à la dernière.
 * Parts égales (chacune vaut 10 000 / n arrondi, ex. 11 mensualités de 909 ou 910) : le total est divisé en n
 * montants égaux, car 10 000 / n n'est pas toujours entier (660 000 en 11 mois = 11 × 60 000, pas 59 994 et 60 060).
 */
export function splitByShares(total: bigint, shares: readonly number[]): bigint[] {
  if (shares.length === 0) return [];
  const n = shares.length;
  const low = Math.floor(FULL_SHARE / n);
  const high = Math.ceil(FULL_SHARE / n);
  if (n > 1 && shares.every((share) => share === low || share === high)) {
    const each = total / BigInt(n);
    const parts = shares.map(() => each);
    parts[n - 1]! += total - each * BigInt(n);
    return parts;
  }
  const parts = shares.map((share) => (total * BigInt(share)) / BigInt(FULL_SHARE));
  const used = parts.reduce((s, p) => s + p, 0n);
  parts[parts.length - 1]! += total - used;
  return parts;
}

export interface PlanStep {
  label: string;
  dueDate: string;
  share: number;
}

export interface ScheduleLine {
  amount: bigint;
  inInstallments: boolean;
}

/**
 * Échéancier d'une facture : les frais échelonnés sont répartis selon le plan, les frais non échelonnés (dossier,
 * inscription) s'ajoutent à la première échéance. Les échéances nulles disparaissent.
 */
export function buildSchedule(
  lines: readonly ScheduleLine[],
  steps: readonly PlanStep[],
): { label: string; dueDate: string; amount: bigint }[] {
  const upfront = lines.filter((l) => !l.inInstallments).reduce((s, l) => s + l.amount, 0n);
  const spread = lines.filter((l) => l.inInstallments).reduce((s, l) => s + l.amount, 0n);
  const parts = splitByShares(
    spread,
    steps.map((s) => s.share),
  );
  if (parts.length > 0) parts[0]! += upfront;
  return steps
    .map((s, i) => ({ label: s.label, dueDate: s.dueDate, amount: parts[i] ?? 0n }))
    .filter((s) => s.amount > 0n);
}

/** Retire `reduction` en partant de la dernière échéance (une remise allège la fin de l'échéancier). */
export function reduceTail<T extends { amount: bigint }>(
  installments: readonly T[],
  reduction: bigint,
): T[] {
  let left = reduction;
  const out = installments.map((i) => ({ ...i }));
  for (let k = out.length - 1; k >= 0 && left > 0n; k -= 1) {
    const take = out[k]!.amount < left ? out[k]!.amount : left;
    out[k]!.amount -= take;
    left -= take;
  }
  if (left > 0n) throw new RangeError('La réduction dépasse le total de l’échéancier.');
  return out.filter((i) => i.amount > 0n);
}

export interface InstallmentState {
  credited: bigint;
  paid: bigint;
  remaining: bigint;
  overdue: boolean;
}

/**
 * État de chaque échéance : les avoirs effacent les dernières échéances, les paiements règlent les premières.
 * Une échéance est en retard si sa date est passée (strictement avant `today`) et qu'il en reste à payer.
 */
export function scheduleState(
  installments: readonly { amount: bigint; dueDate: string }[],
  paid: bigint,
  credited: bigint,
  today: string,
): InstallmentState[] {
  const credits = installments.map(() => 0n);
  let left = credited;
  for (let k = installments.length - 1; k >= 0 && left > 0n; k -= 1) {
    const take = installments[k]!.amount < left ? installments[k]!.amount : left;
    credits[k] = take;
    left -= take;
  }
  let pay = paid;
  return installments.map((inst, k) => {
    const effective = inst.amount - credits[k]!;
    const settled = effective < pay ? effective : pay;
    pay -= settled;
    const remaining = effective - settled;
    return {
      credited: credits[k]!,
      paid: settled,
      remaining,
      overdue: remaining > 0n && inst.dueDate < today,
    };
  });
}

export type StoredInvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'cancelled';

/** Statut enregistré d'une facture émise après un paiement ou un avoir. */
export function settledStatus(total: bigint, paid: bigint, credited: bigint): StoredInvoiceStatus {
  const balance = total - paid - credited;
  if (balance <= 0n) return paid > 0n ? 'paid' : 'cancelled';
  return paid > 0n ? 'partially_paid' : 'issued';
}

/** Statut affiché : « en retard » quand une échéance passée n'est pas réglée. */
export function displayStatus(
  stored: StoredInvoiceStatus,
  states: readonly InstallmentState[],
): StoredInvoiceStatus | 'overdue' {
  if ((stored === 'issued' || stored === 'partially_paid') && states.some((s) => s.overdue)) {
    return 'overdue';
  }
  return stored;
}

/** Montant d'une remise en pourcentage (points de base), arrondi au franc inférieur (en faveur de l'établissement). */
export function percentAmount(base: bigint, rate: number): bigint {
  return (base * BigInt(rate)) / BigInt(FULL_SHARE);
}

/** La remise attend une validation si son montant atteint le seuil des réglages. */
export function needsApproval(amount: bigint, threshold: bigint): boolean {
  return amount >= threshold;
}

export interface StructureScope {
  programId: string | null;
  levelId: string | null;
  studentCategory: string | null;
  enrollmentTypes: readonly string[];
}

export interface EnrollmentFacts {
  programId: string;
  levelId: string;
  category: string | null;
  type: string;
}

/**
 * Pertinence d'une grille pour une inscription : null si elle ne s'applique pas, sinon un score (le niveau pèse
 * plus que la formation, puis la catégorie, puis le type d'inscription). La grille au plus haut score l'emporte.
 */
export function structureScore(s: StructureScope, e: EnrollmentFacts): number | null {
  if (s.programId && s.programId !== e.programId) return null;
  if (s.levelId && s.levelId !== e.levelId) return null;
  if (s.studentCategory && s.studentCategory.toLowerCase() !== (e.category ?? '').toLowerCase()) {
    return null;
  }
  if (s.enrollmentTypes.length > 0 && !s.enrollmentTypes.includes(e.type)) return null;
  return (
    (s.levelId ? 8 : 0) +
    (s.programId ? 4 : 0) +
    (s.studentCategory ? 2 : 0) +
    (s.enrollmentTypes.length > 0 ? 1 : 0)
  );
}

/** Types d'inscription qui ne donnent jamais lieu à une facture automatique. */
export const NOT_INVOICED_ENROLLMENTS: readonly string[] = ['suspension', 'reinstatement'];
