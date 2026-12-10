/**
 * Montants en francs CFA (XOF), toujours en ENTIERS (CLAUDE.md §5.4).
 * On manipule des `bigint` : jamais de `number` à virgule pour de l'argent.
 */

export const DEFAULT_CURRENCY = 'XOF' as const;

/** Espace fine insécable, séparateur de milliers en typographie française. */
const THOUSANDS_SEPARATOR = '\u202f';

export class InvalidAmountError extends Error {
  constructor(value: unknown) {
    super(`Montant invalide : ${String(value)}. Un montant FCFA doit être un nombre entier.`);
    this.name = 'InvalidAmountError';
  }
}

/**
 * Convertit une valeur reçue (formulaire, JSON, base) en montant FCFA entier.
 * Refuse les décimales, les valeurs non numériques et les nombres non sûrs.
 */
export function toFcfa(value: bigint | number | string): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new InvalidAmountError(value);
    return BigInt(value);
  }
  const normalized = value.replace(/[\s\u00a0\u202f]/g, '');
  if (!/^-?\d+$/.test(normalized)) throw new InvalidAmountError(value);
  return BigInt(normalized);
}

/** Additionne des montants FCFA sans perte de précision. */
export function sumFcfa(amounts: Iterable<bigint>): bigint {
  let total = 0n;
  for (const amount of amounts) total += amount;
  return total;
}

/** Formate un montant : `500000n` → `500 000 FCFA` (espaces fines insécables). */
export function formatFcfa(
  amount: bigint | number | string,
  options: { withUnit?: boolean } = {},
): string {
  const value = toFcfa(amount);
  const negative = value < 0n;
  const digits = (negative ? -value : value).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSANDS_SEPARATOR);
  const signed = negative ? `-${grouped}` : grouped;
  return options.withUnit === false ? signed : `${signed} FCFA`;
}
