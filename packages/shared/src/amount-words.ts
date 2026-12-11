/**
 * Montant en toutes lettres, en français (orthographe traditionnelle), pour les reçus et les factures :
 * 1 325 000 → « un million trois cent vingt-cinq mille ».
 */

const UNITS = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

/** 0 à 99 ; `final` : le nombre termine le montant (accord de « quatre-vingts »). */
function belowHundred(n: number, final: boolean): string {
  if (n < 20) return UNITS[n]!;
  if (n < 70) {
    const tens = TENS[Math.floor(n / 10)]!;
    const unit = n % 10;
    if (unit === 0) return tens;
    return unit === 1 ? `${tens} et un` : `${tens}-${UNITS[unit]}`;
  }
  if (n < 80) return n === 71 ? 'soixante et onze' : `soixante-${UNITS[n - 60]}`;
  if (n === 80) return final ? 'quatre-vingts' : 'quatre-vingt';
  return `quatre-vingt-${UNITS[n - 80]}`;
}

/** 0 à 999. */
function belowThousand(n: number, final: boolean): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) {
    if (hundreds === 1) parts.push('cent');
    else parts.push(`${UNITS[hundreds]} ${rest === 0 && final ? 'cents' : 'cent'}`);
  }
  if (rest > 0) parts.push(belowHundred(rest, final));
  return parts.join(' ');
}

const SCALES: { value: bigint; singular: string; plural: string }[] = [
  { value: 1_000_000_000n, singular: 'milliard', plural: 'milliards' },
  { value: 1_000_000n, singular: 'million', plural: 'millions' },
];

export function amountInWords(amount: bigint | number): string {
  let n = BigInt(amount);
  if (n < 0n) return `moins ${amountInWords(-n)}`;
  if (n === 0n) return 'zéro';
  const parts: string[] = [];
  for (const scale of SCALES) {
    const count = n / scale.value;
    if (count > 0n) {
      // « cent » et « quatre-vingt » restent au singulier devant million / milliard.
      parts.push(`${amountInWords(count)} ${count === 1n ? scale.singular : scale.plural}`);
      n %= scale.value;
    }
  }
  const thousands = Number(n / 1000n);
  const rest = Number(n % 1000n);
  if (thousands > 0) {
    parts.push(thousands === 1 ? 'mille' : `${belowThousand(thousands, false)} mille`);
  }
  if (rest > 0) parts.push(belowThousand(rest, true));
  return parts.join(' ');
}
