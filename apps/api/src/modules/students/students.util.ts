/** Date du jour à Dakar (AAAA-MM-JJ). */
export function todayIso(timeZone = 'Africa/Dakar'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

/** Normalise un numéro de téléphone pour la comparaison des doublons (chiffres et « + » seulement). */
export function normalizePhone(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.replace(/[^\d+]/g, '');
  return v.length >= 6 ? v : null;
}
