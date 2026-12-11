/**
 * Nombre rationnel exact (numérateur / dénominateur en BigInt) pour le calcul des moyennes.
 * Aucune erreur d'arrondi binaire : 9,995 arrondi à deux décimales donne 10,00 et jamais 9,99 ; un seuil de 10 est
 * comparé exactement. Les arrondis ne se font qu'aux endroits fixés par la règle de calcul.
 */
export class Rational {
  private constructor(
    readonly num: bigint,
    readonly den: bigint,
  ) {}

  static readonly ZERO = new Rational(0n, 1n);

  static of(num: bigint, den = 1n): Rational {
    if (den === 0n) throw new RangeError('Division par zéro.');
    if (den < 0n) {
      num = -num;
      den = -den;
    }
    const g = gcd(num < 0n ? -num : num, den);
    return new Rational(num / g, den / g);
  }

  /** Lit un nombre décimal (« 12,5 », « 12.50 », 12.5). Refuse ce qui n'est pas un décimal fini. */
  static parse(value: number | string): Rational {
    const text = typeof value === 'number' ? numberToDecimalString(value) : value.trim();
    const match = /^(-?)(\d+)(?:[.,](\d+))?$/.exec(text);
    if (!match) throw new RangeError(`Valeur numérique invalide : « ${String(value)} ».`);
    const [, sign, int, frac = ''] = match;
    const num = BigInt(`${int}${frac}`) * (sign === '-' ? -1n : 1n);
    return Rational.of(num, 10n ** BigInt(frac.length));
  }

  add(other: Rational): Rational {
    return Rational.of(this.num * other.den + other.num * this.den, this.den * other.den);
  }

  mul(other: Rational): Rational {
    return Rational.of(this.num * other.num, this.den * other.den);
  }

  div(other: Rational): Rational {
    return Rational.of(this.num * other.den, this.den * other.num);
  }

  compare(other: Rational): -1 | 0 | 1 {
    const left = this.num * other.den;
    const right = other.num * this.den;
    return left < right ? -1 : left > right ? 1 : 0;
  }

  gte(other: Rational): boolean {
    return this.compare(other) >= 0;
  }

  lt(other: Rational): boolean {
    return this.compare(other) < 0;
  }

  isZero(): boolean {
    return this.num === 0n;
  }

  /** Arrondi à `decimals` décimales : au plus proche (0,5 vers le haut) ou par troncature. */
  round(decimals: number, mode: 'half_up' | 'truncate'): Rational {
    const scale = 10n ** BigInt(decimals);
    const scaled = this.num * scale;
    let q = floorDiv(scaled, this.den);
    if (mode === 'half_up') {
      // reste * 2 >= den  ⇔  partie fractionnaire >= 1/2
      const rem = scaled - q * this.den;
      if (rem * 2n >= this.den) q += 1n;
    }
    return Rational.of(q, scale);
  }

  /** Valeur décimale pour l'affichage (exacte quand le nombre a été arrondi). */
  toNumber(): number {
    return Number(this.num) / Number(this.den);
  }

  /** Écriture décimale exacte avec `decimals` chiffres (troncature), pour le stockage en Decimal. */
  toFixed(decimals: number): string {
    const r = this.round(decimals, 'truncate');
    const scale = 10n ** BigInt(decimals);
    const scaled = (r.num * scale) / r.den;
    const negative = scaled < 0n;
    const abs = negative ? -scaled : scaled;
    const int = abs / scale;
    const frac = (abs % scale).toString().padStart(decimals, '0');
    return `${negative ? '-' : ''}${int}${decimals > 0 ? `.${frac}` : ''}`;
  }
}

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a === 0n ? 1n : a;
}

function floorDiv(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
}

/** Écriture décimale d'un nombre JavaScript sans notation scientifique (12.5 → « 12.5 »). */
function numberToDecimalString(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError('Valeur numérique invalide.');
  const text = String(value);
  if (!/e/i.test(text)) return text;
  return value.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
}

/** Moyenne pondérée exacte ; null si la somme des poids est nulle. */
export function weightedMean(
  items: readonly { value: Rational; weight: Rational }[],
): Rational | null {
  let total = Rational.ZERO;
  let weights = Rational.ZERO;
  for (const item of items) {
    total = total.add(item.value.mul(item.weight));
    weights = weights.add(item.weight);
  }
  return weights.isZero() ? null : total.div(weights);
}
