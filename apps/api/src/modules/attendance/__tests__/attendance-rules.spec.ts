import { describe, expect, it } from 'vitest';
import {
  QR_WINDOW_MS,
  checkQrToken,
  newQrSecret,
  parseQrToken,
  qrStatus,
  qrWindow,
  reachedThresholds,
  signQrToken,
  totals,
} from '../attendance-rules';

const id = '0f8c2b1e-5d7a-4c3b-9a1e-2b3c4d5e6f70';

describe('QR dynamique', () => {
  const secret = newQrSecret();
  const now = new Date('2027-01-11T08:10:05Z');
  const window = qrWindow(now);

  it('un jeton de la fenêtre courante est accepté', () => {
    const parsed = parseQrToken(signQrToken(id, secret, window))!;
    expect(parsed).toMatchObject({ sessionId: id, window });
    expect(checkQrToken(parsed, secret, now)).toBe('ok');
  });

  it('la fenêtre précédente reste acceptée (rotation pendant le scan), pas au-delà', () => {
    const prev = parseQrToken(signQrToken(id, secret, window - 1))!;
    expect(checkQrToken(prev, secret, now)).toBe('ok');
    const old = parseQrToken(signQrToken(id, secret, window - 2))!;
    expect(checkQrToken(old, secret, now)).toBe('expired');
    const later = new Date(now.getTime() + 2 * QR_WINDOW_MS);
    expect(checkQrToken(parseQrToken(signQrToken(id, secret, window))!, secret, later)).toBe(
      'expired',
    );
  });

  it('signature fausse, autre secret ou fenêtre future : invalide', () => {
    const token = signQrToken(id, secret, window);
    const tampered = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    expect(checkQrToken(parseQrToken(tampered)!, secret, now)).toBe('invalid');
    expect(checkQrToken(parseQrToken(token)!, newQrSecret(), now)).toBe('invalid');
    const future = parseQrToken(signQrToken(id, secret, window + 1))!;
    expect(checkQrToken(future, secret, now)).toBe('invalid');
  });

  it('un jeton mal formé est rejeté à la lecture', () => {
    expect(parseQrToken('abc')).toBeNull();
    expect(parseQrToken(`${id}.12.court`)).toBeNull();
  });

  it('présent dans le délai de tolérance, en retard au-delà', () => {
    const start = new Date('2027-01-11T08:00:00Z');
    expect(qrStatus(start, new Date('2027-01-11T08:10:00Z'), 15)).toEqual({
      status: 'present',
      lateMinutes: null,
    });
    expect(qrStatus(start, new Date('2027-01-11T08:25:30Z'), 15)).toEqual({
      status: 'late',
      lateMinutes: 25,
    });
  });
});

describe('totaux et seuils', () => {
  const records = (spec: Record<string, number>) =>
    Object.entries(spec).flatMap(([status, n]) =>
      Array.from({ length: n }, () => ({ status: status as 'present' })),
    );

  it('compte les statuts ; une absence excusée n’est pas une absence non justifiée', () => {
    const t = totals(records({ present: 6, absent: 2, late: 1, excused: 1 }));
    expect(t).toEqual({
      sessions: 10,
      present: 6,
      absent: 2,
      late: 1,
      excused: 1,
      unjustifiedAbsences: 2,
      absenceRate: 20,
    });
    expect(totals([]).absenceRate).toBe(0);
  });

  it('seuils atteints dès l’égalité ; le taux attend 5 séances appelées', () => {
    const t = totals(records({ present: 5, absent: 3, late: 2 }));
    expect(reachedThresholds(t, { maxAbsences: 3, maxAbsenceRate: 30, maxLates: 3 })).toEqual([
      { kind: 'absences', value: 3, threshold: 3 },
      { kind: 'absence_rate', value: 30, threshold: 30 },
    ]);
    const early = totals(records({ absent: 2, present: 1 }));
    expect(
      reachedThresholds(early, { maxAbsences: null, maxAbsenceRate: 20, maxLates: null }),
    ).toEqual([]);
    expect(reachedThresholds(t, { maxAbsences: null, maxAbsenceRate: null, maxLates: 2 })).toEqual([
      { kind: 'lates', value: 2, threshold: 2 },
    ]);
  });
});
