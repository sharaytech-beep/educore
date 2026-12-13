/** Date d'une actualité, à la française : « 4 août 2025 ». */
export function articleDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

/** Mensualité publiée d'une formation (« 60 000 FCFA »), reprise des frais scolaires du site ; null si absente. */
export function monthlyFee(fees: Array<{ label: string; value: string }>): string | null {
  return fees.find((f) => /mensualit/i.test(f.label))?.value ?? null;
}
