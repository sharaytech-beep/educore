/** Fuseau horaire par défaut d'un établissement (CLAUDE.md §1). */
export const DEFAULT_TIMEZONE = 'Africa/Dakar' as const;

/** Langue d'interface par défaut. */
export const DEFAULT_LOCALE = 'fr-SN' as const;

/**
 * Formate une date pour l'affichage, dans le fuseau de l'établissement.
 * En base, les instants sont stockés en UTC (timestamptz).
 */
export function formatDate(
  date: Date,
  options: { timeZone?: string; withTime?: boolean } = {},
): string {
  return new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: options.timeZone ?? DEFAULT_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(options.withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date);
}

/** Date et heure murales (dans un fuseau donné) d'un instant. weekday : 1 = lundi … 7 = dimanche. */
export interface ZonedParts {
  date: string;
  time: string;
  weekday: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
}

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function toZoned(instant: Date, timeZone: string): ZonedParts {
  const p = Object.fromEntries(
    partsFormatter(timeZone)
      .formatToParts(instant)
      .map((x) => [x.type, x.value]),
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
    weekday: WEEKDAYS[p.weekday as string] ?? 1,
  };
}

/**
 * Instant UTC correspondant à une date (AAAA-MM-JJ) et une heure murale (HH:MM) dans un fuseau, heure d'été comprise.
 * Méthode : on part de l'heure lue comme UTC, puis on corrige du décalage du fuseau à cet instant (deux passes pour
 * les changements d'heure).
 */
export function fromZoned(date: string, time: string, timeZone: string): Date {
  const target = Date.parse(`${date}T${time}:00.000Z`);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const z = toZoned(new Date(guess), timeZone);
    const seen = Date.parse(`${z.date}T${z.time}:00.000Z`);
    guess += target - seen;
  }
  return new Date(guess);
}

/** Jour de la semaine (1 = lundi … 7 = dimanche) d'une date calendaire AAAA-MM-JJ. */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Date calendaire AAAA-MM-JJ décalée de `days` jours. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
