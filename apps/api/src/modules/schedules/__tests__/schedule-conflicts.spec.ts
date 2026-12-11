import { describe, expect, it } from 'vitest';
import {
  detectConflicts,
  occurrence,
  seriesDates,
  type Candidate,
  type ConflictContext,
} from '../schedule-conflicts';

const TZ = 'Africa/Dakar';
const T = 'teacher-1';
const C = 'class-1';
const R = 'room-1';

const at = (
  date: string,
  start: string,
  end: string,
  extra: Partial<Candidate> = {},
): Candidate => ({
  ...occurrence(date, start, end, TZ),
  teacherId: T,
  classId: C,
  roomId: R,
  ...extra,
});

const base = (over: Partial<ConflictContext> = {}): ConflictContext => ({
  timeZone: TZ,
  schedule: { startDate: '2026-10-01', endDate: '2027-02-28', name: 'GL-L1-A — S1' },
  existing: [],
  bookings: [],
  room: { name: 'A101', capacity: 40, archived: false },
  classHeadcount: 30,
  className: 'GL-L1-A',
  teacherName: 'Dr Sy',
  unavailabilities: [],
  availability: [],
  planned: { hours: 30, scheduledMinutes: 0 },
  ...over,
});

const existing = (extra: { teacherId?: string; classId?: string; roomId?: string | null }) => ({
  id: 'ex-1',
  teacherId: 'other-teacher',
  classId: 'other-class',
  roomId: 'other-room',
  ...occurrence('2027-01-11', '09:00', '11:00', TZ),
  label: 'Maths, GL-L1-B, Mme Ba',
  ...extra,
});

describe('détection des conflits', () => {
  it('aucun conflit sur un créneau libre', () => {
    expect(detectConflicts([at('2027-01-11', '08:00', '10:00')], base())).toEqual([]);
  });

  it('même salle, même enseignant, même classe : bloquants', () => {
    const c = [at('2027-01-11', '10:00', '12:00')];
    const kinds = (e: ReturnType<typeof existing>) =>
      detectConflicts(c, base({ existing: [e] })).map((x) => [x.kind, x.blocking]);
    expect(kinds(existing({ roomId: R }))).toEqual([['room', true]]);
    expect(kinds(existing({ teacherId: T }))).toEqual([['teacher', true]]);
    expect(kinds(existing({ classId: C }))).toEqual([['class', true]]);
  });

  it('des séances bout à bout ne se chevauchent pas', () => {
    const c = [at('2027-01-11', '11:00', '12:00')];
    expect(detectConflicts(c, base({ existing: [existing({ roomId: R, teacherId: T })] }))).toEqual(
      [],
    );
  });

  it('une séance déplacée ne se compare pas à elle-même', () => {
    const c = [at('2027-01-11', '10:00', '12:00', { sessionId: 'ex-1' })];
    expect(detectConflicts(c, base({ existing: [existing({ roomId: R })] }))).toEqual([]);
  });

  it('réservation de salle et salle archivée : bloquants', () => {
    const c = [at('2027-01-11', '10:00', '12:00')];
    const booked = detectConflicts(
      c,
      base({
        bookings: [
          {
            id: 'b',
            roomId: R,
            title: 'Soutenance',
            ...occurrence('2027-01-11', '11:00', '13:00', TZ),
          },
        ],
      }),
    );
    expect(booked.map((x) => x.kind)).toEqual(['booking']);
    const archived = detectConflicts(
      c,
      base({ room: { name: 'A101', capacity: 40, archived: true } }),
    );
    expect(archived.map((x) => [x.kind, x.blocking])).toEqual([['room_archived', true]]);
  });

  it('hors des dates de l’emploi du temps : bloquant', () => {
    const r = detectConflicts([at('2027-03-01', '08:00', '10:00')], base());
    expect(r.map((x) => [x.kind, x.blocking])).toEqual([['outside_schedule', true]]);
  });

  it('capacité insuffisante : avertissement', () => {
    const r = detectConflicts([at('2027-01-11', '08:00', '10:00')], base({ classHeadcount: 45 }));
    expect(r.map((x) => [x.kind, x.blocking])).toEqual([['capacity', false]]);
    expect(r[0]!.message).toContain('40 places pour 45');
  });

  it('enseignant indisponible ou hors de ses disponibilités : avertissements', () => {
    const c = [at('2027-01-11', '08:00', '10:00')];
    const off = detectConflicts(
      c,
      base({
        unavailabilities: [
          { reason: 'Colloque', ...occurrence('2027-01-10', '00:00', '23:59', TZ) },
          { reason: 'Mission', ...occurrence('2027-01-11', '09:00', '18:00', TZ) },
        ],
      }),
    );
    expect(off.map((x) => [x.kind, x.blocking])).toEqual([['unavailable', false]]);
    expect(off[0]!.message).toContain('Mission');
    const slots = [{ weekday: 1, startMinute: 8 * 60, endMinute: 12 * 60 }];
    expect(detectConflicts(c, base({ availability: slots }))).toEqual([]);
    const late = [at('2027-01-11', '11:00', '13:00')];
    expect(detectConflicts(late, base({ availability: slots })).map((x) => x.kind)).toEqual([
      'outside_availability',
    ]);
    const tuesday = [at('2027-01-12', '08:00', '10:00')];
    expect(detectConflicts(tuesday, base({ availability: slots })).map((x) => x.kind)).toEqual([
      'outside_availability',
    ]);
  });

  it('volume prévu dépassé : avertissement unique pour la série', () => {
    const dates = seriesDates('2026-10-05', '2027-01-31', 1);
    const c = dates.map((d) => at(d, '08:00', '10:00'));
    const r = detectConflicts(c, base({ planned: { hours: 30, scheduledMinutes: 0 } }));
    expect(r.filter((x) => x.kind === 'planned_hours')).toHaveLength(1);
    expect(r.every((x) => !x.blocking)).toBe(true);
  });

  it('les séances demandées ne se chevauchent pas entre elles', () => {
    const r = detectConflicts(
      [at('2027-01-11', '08:00', '10:00'), at('2027-01-11', '09:00', '11:00')],
      base(),
    );
    expect(r.map((x) => [x.kind, x.blocking])).toEqual([['class', true]]);
  });
});

describe('récurrence hebdomadaire', () => {
  it('toutes les semaines à partir du premier jour demandé', () => {
    expect(seriesDates('2027-01-06', '2027-01-31', 1)).toEqual([
      '2027-01-11',
      '2027-01-18',
      '2027-01-25',
    ]);
  });

  it('une semaine sur deux, borne de fin incluse', () => {
    expect(seriesDates('2027-01-11', '2027-02-08', 1, 2)).toEqual([
      '2027-01-11',
      '2027-01-25',
      '2027-02-08',
    ]);
  });

  it('heures murales de Dakar converties en UTC (UTC+0)', () => {
    const o = occurrence('2027-01-11', '08:00', '10:00', TZ);
    expect(o.startsAt.toISOString()).toBe('2027-01-11T08:00:00.000Z');
    expect(o.endsAt.toISOString()).toBe('2027-01-11T10:00:00.000Z');
    const paris = occurrence('2027-07-05', '08:00', '10:00', 'Europe/Paris');
    expect(paris.startsAt.toISOString()).toBe('2027-07-05T06:00:00.000Z');
  });
});
