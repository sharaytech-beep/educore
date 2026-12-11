import { addDays, fromZoned, isoWeekday, toZoned } from '@educore/shared';
import type { ScheduleConflict } from '@educore/validation';

/** Séance candidate (à créer ou à déplacer). */
export interface Candidate {
  date: string;
  startsAt: Date;
  endsAt: Date;
  teacherId: string;
  classId: string;
  roomId: string | null;
  /** Séance déplacée : exclue des comparaisons. */
  sessionId?: string;
}

/** Séance existante qui chevauche la fenêtre étudiée. */
export interface Existing {
  id: string;
  teacherId: string;
  classId: string;
  roomId: string | null;
  startsAt: Date;
  endsAt: Date;
  label: string;
}

export interface Booking {
  id: string;
  roomId: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
}

export interface ConflictContext {
  timeZone: string;
  schedule: { startDate: string; endDate: string; name: string };
  existing: Existing[];
  bookings: Booking[];
  room: { name: string; capacity: number; archived: boolean } | null;
  classHeadcount: number;
  className: string;
  teacherName: string;
  unavailabilities: { startsAt: Date; endsAt: Date; reason: string | null }[];
  /** Créneaux hebdomadaires déclarés (vide = aucune contrainte). */
  availability: { weekday: number; startMinute: number; endMinute: number }[];
  /** Volume prévu de l'affectation et minutes déjà programmées (hors séances déplacées). */
  planned: { hours: number; scheduledMinutes: number } | null;
}

const overlaps = (a: { startsAt: Date; endsAt: Date }, b: { startsAt: Date; endsAt: Date }) =>
  a.startsAt < b.endsAt && b.startsAt < a.endsAt;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

const frDate = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Conflits d'un ensemble de séances candidates (D-39) :
 *  - bloquants : même salle (séance ou réservation), même enseignant, même classe sur un créneau qui se chevauche ;
 *    séance hors des dates de l'emploi du temps ; salle archivée ;
 *  - avertissements (forçables avec un motif) : capacité de la salle inférieure à l'effectif de la classe,
 *    enseignant indisponible, hors de ses créneaux de disponibilité déclarés, volume prévu de l'affectation dépassé.
 * Les candidates sont aussi comparées entre elles (une série ne se chevauche pas elle-même).
 */
export function detectConflicts(candidates: Candidate[], ctx: ConflictContext): ScheduleConflict[] {
  const out: ScheduleConflict[] = [];
  const seen = new Set<string>();
  const push = (c: ScheduleConflict) => {
    const key = `${c.kind}|${c.date}|${c.sessionId ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };
  const excluded = new Set(candidates.map((c) => c.sessionId).filter(Boolean));
  const others = ctx.existing.filter((e) => !excluded.has(e.id));

  candidates.forEach((c, i) => {
    const local = toZoned(c.startsAt, ctx.timeZone);
    const end = toZoned(c.endsAt, ctx.timeZone);
    const when = `${frDate(c.date)} ${local.time}–${end.time}`;

    if (c.date < ctx.schedule.startDate || c.date > ctx.schedule.endDate) {
      push({
        kind: 'outside_schedule',
        blocking: true,
        date: c.date,
        message: `${frDate(c.date)} est hors de la période de « ${ctx.schedule.name} » (${frDate(ctx.schedule.startDate)} – ${frDate(ctx.schedule.endDate)}).`,
      });
    }
    for (const e of others) {
      if (!overlaps(c, e)) continue;
      if (c.roomId && e.roomId === c.roomId) {
        push({
          kind: 'room',
          blocking: true,
          date: c.date,
          sessionId: e.id,
          message: `${when} : salle ${ctx.room?.name ?? ''} déjà occupée (${e.label}).`,
        });
      }
      if (e.teacherId === c.teacherId) {
        push({
          kind: 'teacher',
          blocking: true,
          date: c.date,
          sessionId: e.id,
          message: `${when} : ${ctx.teacherName} a déjà un cours (${e.label}).`,
        });
      }
      if (e.classId === c.classId) {
        push({
          kind: 'class',
          blocking: true,
          date: c.date,
          sessionId: e.id,
          message: `${when} : ${ctx.className} a déjà un cours (${e.label}).`,
        });
      }
    }
    for (const other of candidates.slice(i + 1)) {
      if (overlaps(c, other)) {
        push({
          kind: 'class',
          blocking: true,
          date: c.date,
          message: `${when} : deux séances demandées se chevauchent.`,
        });
      }
    }
    if (c.roomId) {
      for (const b of ctx.bookings) {
        if (b.roomId === c.roomId && overlaps(c, b)) {
          push({
            kind: 'booking',
            blocking: true,
            date: c.date,
            message: `${when} : salle ${ctx.room?.name ?? ''} réservée (${b.title}).`,
          });
        }
      }
      if (ctx.room?.archived) {
        push({
          kind: 'room_archived',
          blocking: true,
          date: c.date,
          message: `La salle ${ctx.room.name} est archivée.`,
        });
      }
      if (ctx.room && ctx.classHeadcount > ctx.room.capacity) {
        push({
          kind: 'capacity',
          blocking: false,
          date: c.date,
          message: `Salle ${ctx.room.name} : ${ctx.room.capacity} places pour ${ctx.classHeadcount} étudiants inscrits en ${ctx.className}.`,
        });
      }
    }
    for (const u of ctx.unavailabilities) {
      if (overlaps(c, u)) {
        push({
          kind: 'unavailable',
          blocking: false,
          date: c.date,
          message: `${when} : ${ctx.teacherName} est indisponible${u.reason ? ` (${u.reason})` : ''}.`,
        });
      }
    }
    if (ctx.availability.length > 0) {
      const start = minutesOf(local.time);
      const stop = local.date === end.date ? minutesOf(end.time) : 24 * 60;
      const inside = ctx.availability.some(
        (s) => s.weekday === local.weekday && s.startMinute <= start && s.endMinute >= stop,
      );
      if (!inside) {
        push({
          kind: 'outside_availability',
          blocking: false,
          date: c.date,
          message: `${when} : en dehors des disponibilités déclarées par ${ctx.teacherName}.`,
        });
      }
    }
  });

  if (ctx.planned && candidates.length > 0) {
    const added = candidates.reduce(
      (s, c) => s + (c.endsAt.getTime() - c.startsAt.getTime()) / 60_000,
      0,
    );
    const total = ctx.planned.scheduledMinutes + added;
    if (total > ctx.planned.hours * 60) {
      push({
        kind: 'planned_hours',
        blocking: false,
        date: candidates[0]!.date,
        message: `Volume prévu dépassé : ${frHours(total / 60)} h programmées pour ${frHours(ctx.planned.hours)} h prévues.`,
      });
    }
  }
  return out;
}

/**
 * Dates d'une série hebdomadaire entre deux dates (incluses), toutes les `interval` semaines à partir de la première
 * occurrence du jour demandé.
 */
export function seriesDates(
  fromDate: string,
  untilDate: string,
  weekday: number,
  interval = 1,
): string[] {
  let first = fromDate;
  while (isoWeekday(first) !== weekday) first = addDays(first, 1);
  const dates: string[] = [];
  for (let d = first; d <= untilDate; d = addDays(d, 7 * interval)) dates.push(d);
  return dates;
}

/** Instants d'une séance à partir de sa date et de ses heures murales dans le fuseau de l'établissement. */
export function occurrence(date: string, startTime: string, endTime: string, timeZone: string) {
  return {
    date,
    startsAt: fromZoned(date, startTime, timeZone),
    endsAt: fromZoned(date, endTime, timeZone),
  };
}

/** 87.5 → « 87,5 » (une décimale au plus, virgule française). */
function frHours(hours: number): string {
  return String(Math.round(hours * 10) / 10).replace('.', ',');
}
