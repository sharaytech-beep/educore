import { describe, expect, it } from 'vitest';
import {
  availableCredit,
  checkAllocations,
  daysLate,
  expectedCash,
  planAllocation,
  planRelease,
  recoveryRate,
  reminderStage,
} from '../payments.rules';

describe('planAllocation', () => {
  const invoices = [
    { id: 'b', balance: 300_000n, firstDueDate: '2027-01-10', issuedAt: '2026-09-01' },
    { id: 'a', balance: 100_000n, firstDueDate: '2026-10-01', issuedAt: '2026-09-02' },
    { id: 'c', balance: 0n, firstDueDate: '2026-01-01', issuedAt: '2026-01-01' },
  ];

  it('règle d’abord l’échéance la plus ancienne, sans dépasser le reste dû', () => {
    expect(planAllocation(invoices, 250_000n)).toEqual({
      allocations: [
        { invoiceId: 'a', amount: 100_000n },
        { invoiceId: 'b', amount: 150_000n },
      ],
      remainder: 0n,
    });
  });

  it('le surplus devient un trop-perçu', () => {
    expect(planAllocation(invoices, 450_000n).remainder).toBe(50_000n);
  });

  it('sans facture ouverte, tout est trop-perçu', () => {
    expect(planAllocation([], 10_000n)).toEqual({ allocations: [], remainder: 10_000n });
  });
});

describe('checkAllocations', () => {
  const balances = new Map([
    ['a', 100_000n],
    ['b', 300_000n],
  ]);

  it('accepte des affectations dans le reste dû et le montant', () => {
    expect(checkAllocations([{ invoiceId: 'a', amount: 100_000n }], balances, 120_000n)).toBeNull();
  });

  it('refuse la sur-affectation d’une facture', () => {
    expect(checkAllocations([{ invoiceId: 'a', amount: 100_001n }], balances, 200_000n)?.code).toBe(
      'ALLOCATION_EXCEEDS_BALANCE',
    );
  });

  it('refuse des affectations supérieures au paiement', () => {
    expect(
      checkAllocations(
        [
          { invoiceId: 'a', amount: 100_000n },
          { invoiceId: 'b', amount: 100_000n },
        ],
        balances,
        150_000n,
      )?.code,
    ).toBe('ALLOCATION_EXCEEDS_PAYMENT');
  });

  it('refuse une facture qui n’est pas ouverte', () => {
    expect(checkAllocations([{ invoiceId: 'z', amount: 1n }], balances, 10n)?.code).toBe(
      'INVOICE_NOT_PAYABLE',
    );
  });
});

describe('planRelease', () => {
  it('libère en partant du paiement le plus récent', () => {
    expect(
      planRelease(
        [
          { paymentId: 'p1', net: 200_000n, createdAt: '2026-10-01T10:00:00Z' },
          { paymentId: 'p2', net: 100_000n, createdAt: '2026-11-01T10:00:00Z' },
        ],
        150_000n,
      ),
    ).toEqual([
      { paymentId: 'p2', amount: 100_000n },
      { paymentId: 'p1', amount: 50_000n },
    ]);
  });

  it('refuse de libérer plus que les paiements affectés', () => {
    expect(() => planRelease([{ paymentId: 'p', net: 1n, createdAt: 'x' }], 2n)).toThrow(
      RangeError,
    );
  });
});

describe('caisse, retards, relances, recouvrement', () => {
  it('trop-perçu disponible', () => {
    expect(
      availableCredit({
        status: 'valid',
        amount: 500n,
        allocatedAmount: 300n,
        refundedAmount: 50n,
      }),
    ).toBe(150n);
    expect(
      availableCredit({
        status: 'cancelled',
        amount: 500n,
        allocatedAmount: 0n,
        refundedAmount: 0n,
      }),
    ).toBe(0n);
  });

  it('montant attendu en caisse', () => {
    expect(expectedCash(50_000n, [200_000n, -15_000n, -200_000n])).toBe(35_000n);
  });

  it('jours de retard', () => {
    expect(daysLate('2026-12-01', '2026-12-11')).toBe(10);
    expect(daysLate('2026-12-11', '2026-12-11')).toBe(0);
    expect(daysLate('2026-12-20', '2026-12-11')).toBe(0);
  });

  it('palier de relance : le plus haut atteint, une seule fois', () => {
    expect(reminderStage(3, [7, 30], [])).toBeNull();
    expect(reminderStage(8, [7, 30], [])).toBe(7);
    expect(reminderStage(8, [7, 30], [7])).toBeNull();
    expect(reminderStage(31, [7, 30], [7])).toBe(30);
    // Première détection tardive : une seule relance (palier 30), pas deux.
    expect(reminderStage(40, [7, 30], [])).toBe(30);
    expect(reminderStage(40, [7, 30], [30])).toBeNull();
  });

  it('taux de recouvrement', () => {
    expect(recoveryRate(200_000n, 500_000n, 0n)).toBe(40);
    expect(recoveryRate(1n, 3n, 0n)).toBe(33.3);
    expect(recoveryRate(0n, 0n, 0n)).toBeNull();
  });
});
