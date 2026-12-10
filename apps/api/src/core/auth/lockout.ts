/**
 * Verrouillage progressif après des échecs consécutifs (connexion, puis saisie du code MFA).
 * Pure et testée : les tentatives sont lues en base par le service.
 *
 *   5 échecs consécutifs  → 15 minutes
 *   10 échecs consécutifs → 1 heure
 *   15 échecs consécutifs → 24 heures
 *
 * Chaque nouvel échec pendant ou après un verrouillage relance la durée du palier atteint. Un succès remet à zéro.
 */
export const LOCKOUT_STEPS = [
  { failures: 15, minutes: 24 * 60 },
  { failures: 10, minutes: 60 },
  { failures: 5, minutes: 15 },
] as const;

/** Fenêtre d'observation des tentatives. */
export const LOCKOUT_WINDOW_HOURS = 24;

export interface Attempt {
  success: boolean;
  createdAt: Date;
}

export interface LockoutStatus {
  consecutiveFailures: number;
  lockedUntil: Date | null;
}

/** @param attempts tentatives de la fenêtre, de la plus récente à la plus ancienne. */
export function computeLockout(attempts: readonly Attempt[], now: Date): LockoutStatus {
  let consecutiveFailures = 0;
  for (const attempt of attempts) {
    if (attempt.success) break;
    consecutiveFailures += 1;
  }
  const step = LOCKOUT_STEPS.find((s) => consecutiveFailures >= s.failures);
  const last = attempts[0];
  if (!step || !last) return { consecutiveFailures, lockedUntil: null };
  const until = new Date(last.createdAt.getTime() + step.minutes * 60_000);
  return { consecutiveFailures, lockedUntil: until > now ? until : null };
}

/** Message lisible : « 15 minutes », « 1 heure »… */
export function formatWait(until: Date, now: Date): string {
  const minutes = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''}`;
  const hours = Math.ceil(minutes / 60);
  return `${hours} heure${hours > 1 ? 's' : ''}`;
}
