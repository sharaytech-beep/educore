/**
 * Règles de calcul du module 15, sans accès à la base (testées unitairement). Montants en BigInt (FCFA).
 */

export interface OpenInvoice {
  id: string;
  /** Reste dû : total − payé − avoirs. */
  balance: bigint;
  /** Première échéance non réglée (AAAA-MM-JJ), à défaut la date d'émission. */
  firstDueDate: string;
  issuedAt: string;
}

/**
 * Affectation automatique : les échéances les plus anciennes d'abord (puis la facture émise la première), jamais
 * au-delà du reste dû d'une facture. Ce qui reste devient un trop-perçu.
 */
export function planAllocation(
  invoices: readonly OpenInvoice[],
  amount: bigint,
): { allocations: { invoiceId: string; amount: bigint }[]; remainder: bigint } {
  const sorted = [...invoices]
    .filter((i) => i.balance > 0n)
    .sort(
      (a, b) =>
        a.firstDueDate.localeCompare(b.firstDueDate) ||
        a.issuedAt.localeCompare(b.issuedAt) ||
        a.id.localeCompare(b.id),
    );
  let left = amount;
  const allocations: { invoiceId: string; amount: bigint }[] = [];
  for (const invoice of sorted) {
    if (left === 0n) break;
    const take = invoice.balance < left ? invoice.balance : left;
    allocations.push({ invoiceId: invoice.id, amount: take });
    left -= take;
  }
  return { allocations, remainder: left };
}

/** Vérifie des affectations choisies à la main : chacune dans le reste dû, leur total dans le montant. */
export function checkAllocations(
  requested: readonly { invoiceId: string; amount: bigint }[],
  balances: ReadonlyMap<string, bigint>,
  amount: bigint,
): { code: string; message: string } | null {
  let sum = 0n;
  for (const a of requested) {
    const balance = balances.get(a.invoiceId);
    if (balance === undefined) {
      return {
        code: 'INVOICE_NOT_PAYABLE',
        message: 'Une des factures choisies n’est pas ouverte au paiement pour cet étudiant.',
      };
    }
    if (a.amount > balance) {
      return {
        code: 'ALLOCATION_EXCEEDS_BALANCE',
        message: `L’affectation (${a.amount} FCFA) dépasse le reste dû de la facture (${balance} FCFA).`,
      };
    }
    sum += a.amount;
  }
  if (sum > amount) {
    return {
      code: 'ALLOCATION_EXCEEDS_PAYMENT',
      message: `Les affectations (${sum} FCFA) dépassent le montant du paiement (${amount} FCFA).`,
    };
  }
  return null;
}

export interface PaymentShare {
  paymentId: string;
  /** Part nette du paiement sur la facture (somme de ses affectations). */
  net: bigint;
  /** Date d'enregistrement du paiement (ISO). */
  createdAt: string;
}

/**
 * Libère `amount` sur une facture (avoir sur une facture réglée) en partant du paiement le plus récent : la part
 * libérée redevient un trop-perçu de ce paiement.
 */
export function planRelease(
  shares: readonly PaymentShare[],
  amount: bigint,
): { paymentId: string; amount: bigint }[] {
  const sorted = [...shares]
    .filter((s) => s.net > 0n)
    .sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt) || b.paymentId.localeCompare(a.paymentId),
    );
  let left = amount;
  const out: { paymentId: string; amount: bigint }[] = [];
  for (const s of sorted) {
    if (left === 0n) break;
    const take = s.net < left ? s.net : left;
    out.push({ paymentId: s.paymentId, amount: take });
    left -= take;
  }
  if (left > 0n) throw new RangeError('La libération dépasse les paiements affectés.');
  return out;
}

/** Trop-perçu disponible d'un paiement. */
export function availableCredit(p: {
  status: 'valid' | 'cancelled';
  amount: bigint;
  allocatedAmount: bigint;
  refundedAmount: bigint;
}): bigint {
  if (p.status !== 'valid') return 0n;
  return p.amount - p.allocatedAmount - p.refundedAmount;
}

/** Montant attendu en caisse : fond de caisse + mouvements signés (entrées positives, sorties négatives). */
export function expectedCash(openingFloat: bigint, movements: readonly bigint[]): bigint {
  return movements.reduce((s, m) => s + m, openingFloat);
}

/** Jours de retard d'une échéance (0 si elle n'est pas dépassée). */
export function daysLate(dueDate: string, today: string): number {
  const ms = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`);
  return ms > 0 ? Math.floor(ms / 86_400_000) : 0;
}

/**
 * Palier de relance automatique à envoyer pour une échéance : le plus haut palier atteint, sauf si une relance de
 * ce palier ou d'un palier supérieur est déjà partie (une seule relance par palier, pas de rattrapage en rafale).
 */
export function reminderStage(
  late: number,
  stages: readonly number[],
  sent: readonly number[],
): number | null {
  const reached = stages.filter((s) => s <= late);
  if (reached.length === 0) return null;
  const target = Math.max(...reached);
  return sent.some((s) => s >= target) ? null : target;
}

/** Taux de recouvrement en pourcentage (une décimale) ; null s'il n'y a rien à recouvrer. */
export function recoveryRate(paid: bigint, invoiced: bigint, credited: bigint): number | null {
  const due = invoiced - credited;
  if (due <= 0n) return null;
  return Math.round(Number((paid * 1000n) / due)) / 10;
}
