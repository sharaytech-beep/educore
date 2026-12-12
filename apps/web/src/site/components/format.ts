/** Date d'une actualité comme sur le site d'origine : « août 4, 2025 ». */
export function articleDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const month = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' }).format(d);
  return `${month} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}
