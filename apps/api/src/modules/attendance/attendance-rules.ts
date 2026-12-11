import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AttendanceAlertKind, AttendanceStatus, AttendanceTotals } from '@educore/validation';

// ─── QR dynamique (D-44) ───────────────────────────────────────────────────────

/** Le QR affiché par l'enseignant change toutes les 30 secondes. */
export const QR_WINDOW_MS = 30_000;

export function newQrSecret(): string {
  return randomBytes(32).toString('base64url');
}

export function qrWindow(now: Date): number {
  return Math.floor(now.getTime() / QR_WINDOW_MS);
}

function mac(secret: string, sessionId: string, window: number): string {
  return createHmac('sha256', secret)
    .update(`${sessionId}.${window}`)
    .digest('base64url')
    .slice(0, 32);
}

/** Jeton « <appel>.<fenêtre>.<signature> », signé avec le secret propre à l'appel. */
export function signQrToken(sessionId: string, secret: string, window: number): string {
  return `${sessionId}.${window}.${mac(secret, sessionId, window)}`;
}

export function parseQrToken(
  token: string,
): { sessionId: string; window: number; sig: string } | null {
  const match = /^([0-9a-f-]{36})\.(\d{1,15})\.([A-Za-z0-9_-]{32})$/.exec(token.trim());
  if (!match) return null;
  return { sessionId: match[1]!, window: Number(match[2]), sig: match[3]! };
}

export type QrCheck = 'ok' | 'invalid' | 'expired';

/**
 * Vérifie un jeton : signature exacte, et fenêtre courante ou précédente (le scan peut arriver quelques secondes
 * après la rotation). Un jeton plus ancien est expiré ; une fenêtre future est invalide.
 */
export function checkQrToken(
  parsed: { sessionId: string; window: number; sig: string },
  secret: string,
  now: Date,
): QrCheck {
  const expected = Buffer.from(mac(secret, parsed.sessionId, parsed.window));
  const given = Buffer.from(parsed.sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return 'invalid';
  const current = qrWindow(now);
  if (parsed.window > current) return 'invalid';
  if (parsed.window < current - 1) return 'expired';
  return 'ok';
}

/** Statut d'un pointage QR : présent, ou en retard au-delà du délai de tolérance après le début. */
export function qrStatus(
  startsAt: Date,
  now: Date,
  lateAfterMinutes: number,
): { status: 'present' | 'late'; lateMinutes: number | null } {
  const minutes = Math.floor((now.getTime() - startsAt.getTime()) / 60_000);
  if (minutes > lateAfterMinutes) return { status: 'late', lateMinutes: Math.min(minutes, 600) };
  return { status: 'present', lateMinutes: null };
}

// ─── Totaux et seuils (D-45) ───────────────────────────────────────────────────

export function totals(records: Array<{ status: AttendanceStatus }>): AttendanceTotals {
  const t = { sessions: records.length, present: 0, absent: 0, late: 0, excused: 0 };
  for (const r of records) t[r.status] += 1;
  return {
    ...t,
    unjustifiedAbsences: t.absent,
    absenceRate: t.sessions === 0 ? 0 : Math.round((t.absent / t.sessions) * 100),
  };
}

export interface ThresholdRule {
  maxAbsences: number | null;
  maxAbsenceRate: number | null;
  maxLates: number | null;
}

/**
 * Seuils atteints : absences non justifiées, taux d'absence non justifiée (à partir de 5 séances appelées, pour ne
 * pas alerter sur la première absence de l'année) et retards. Un seuil est atteint dès que la valeur l'égale.
 */
export const MIN_SESSIONS_FOR_RATE = 5;

export function reachedThresholds(
  t: AttendanceTotals,
  rule: ThresholdRule,
): Array<{ kind: AttendanceAlertKind; value: number; threshold: number }> {
  const out: Array<{ kind: AttendanceAlertKind; value: number; threshold: number }> = [];
  if (rule.maxAbsences != null && t.unjustifiedAbsences >= rule.maxAbsences) {
    out.push({ kind: 'absences', value: t.unjustifiedAbsences, threshold: rule.maxAbsences });
  }
  if (
    rule.maxAbsenceRate != null &&
    t.sessions >= MIN_SESSIONS_FOR_RATE &&
    t.absenceRate >= rule.maxAbsenceRate
  ) {
    out.push({ kind: 'absence_rate', value: t.absenceRate, threshold: rule.maxAbsenceRate });
  }
  if (rule.maxLates != null && t.late >= rule.maxLates) {
    out.push({ kind: 'lates', value: t.late, threshold: rule.maxLates });
  }
  return out;
}
