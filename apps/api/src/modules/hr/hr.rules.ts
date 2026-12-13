/**
 * Règles du module RH (23a), sans accès à la base : jours ouvrés d'un congé, solde annuel, contrat en cours.
 * Les dates sont des chaînes AAAA-MM-JJ (jour civil, fuseau de l'établissement) : aucune heure n'intervient.
 */

const DAY_MS = 86_400_000;

function toUtc(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Jours ouvrés entre deux dates incluses : lundi à vendredi, hors jours fériés. Renvoie aussi les jours fériés
 * rencontrés (pour l'expliquer à l'employé).
 */
export function workingDays(
  start: string,
  end: string,
  holidays: ReadonlySet<string>,
): { days: number; holidays: string[] } {
  let days = 0;
  const met: string[] = [];
  for (let t = toUtc(start); t <= toUtc(end); t += DAY_MS) {
    const weekday = new Date(t).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const date = fromUtc(t);
    if (holidays.has(date)) {
      met.push(date);
      continue;
    }
    days += 1;
  }
  return { days, holidays: met };
}

/** Jours ouvrés d'un congé qui tombent dans l'année civile `year` (un congé à cheval compte sur les deux années). */
export function workingDaysInYear(
  start: string,
  end: string,
  year: number,
  holidays: ReadonlySet<string>,
): number {
  const from = start > `${year}-01-01` ? start : `${year}-01-01`;
  const to = end < `${year}-12-31` ? end : `${year}-12-31`;
  return from > to ? 0 : workingDays(from, to, holidays).days;
}

export interface BalanceInput {
  entitlement: number | null;
  requests: ReadonlyArray<{ startDate: string; endDate: string; status: string }>;
  year: number;
  holidays: ReadonlySet<string>;
}

/** Solde d'un type de congé sur l'année : pris (accordés), en attente, restant (null si non décompté). */
export function leaveBalance({ entitlement, requests, year, holidays }: BalanceInput): {
  taken: number;
  pending: number;
  remaining: number | null;
} {
  let taken = 0;
  let pending = 0;
  for (const r of requests) {
    const days = workingDaysInYear(r.startDate, r.endDate, year, holidays);
    if (r.status === 'approved') taken += days;
    else if (r.status === 'pending') pending += days;
  }
  return { taken, pending, remaining: entitlement === null ? null : entitlement - taken - pending };
}

/** Contrat en vigueur à une date (le plus récent s'il y en avait plusieurs, ce que la base interdit). */
export function currentContract<T extends { startDate: string; endDate: string | null }>(
  contracts: readonly T[],
  today: string,
): T | null {
  return (
    [...contracts]
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .find((c) => c.startDate <= today && (!c.endDate || c.endDate >= today)) ?? null
  );
}

/** Premier et dernier jour d'un mois AAAA-MM. */
export function monthBounds(period: string): { first: string; last: string } {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { first: `${period}-01`, last };
}

/** Violation d'une contrainte d'exclusion PostgreSQL (chevauchement de dates d'un contrat ou d'un congé). */
export function isOverlap(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return (
    text.includes('23P01') || text.includes('_no_overlap') || text.includes('exclusion constraint')
  );
}
