/** Date d'une actualité comme sur le site d'origine : « août 4, 2025 ». */
export function articleDate(iso: string, lang: 'fr' | 'en' = 'fr'): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const locale = lang === 'en' ? 'en-GB' : 'fr-FR';
  const month = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(d);
  return `${month} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}
