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
