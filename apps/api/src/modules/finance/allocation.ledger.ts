import { Injectable } from '@nestjs/common';
import type { TenantTransactionClient } from '@educore/database';
import { conflict, currentInstitutionId, currentUserId, notFound } from '../../core/common';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { FinanceEvents } from './finance.permissions';
import { settledStatus } from './finance.rules';
import { PaymentsRepository } from './payments.repository';
import { availableCredit, planRelease } from './payments.rules';

type Tx = TenantTransactionClient;

/**
 * Registre des affectations (module 15) : seul endroit qui modifie le payé d'une facture et la part affectée d'un
 * paiement. Les affectations sont en ajout seul ; une libération est une affectation négative.
 * Ordre des verrous, partout : factures (par identifiant croissant), puis paiement.
 */
@Injectable()
export class AllocationLedger {
  constructor(
    private readonly repository: PaymentsRepository,
    private readonly events: DomainEventsService,
  ) {}

  /**
   * Affecte `amount` du paiement à la facture. L'appelant a verrouillé la facture puis le paiement : le reste dû
   * et le trop-perçu sont relus sous verrou, la sur-affectation est refusée (et la base la refuserait aussi).
   */
  async allocate(
    tx: Tx,
    paymentId: string,
    invoiceId: string,
    amount: bigint,
    reason: string | null = null,
  ): Promise<void> {
    const invoice = await this.repository.findIssuedInvoice(tx, invoiceId);
    if (!invoice) throw notFound('Facture introuvable.');
    if (
      invoice.kind !== 'invoice' ||
      (invoice.status !== 'issued' && invoice.status !== 'partially_paid')
    ) {
      throw conflict(
        'INVOICE_NOT_PAYABLE',
        `La facture ${invoice.number ?? ''} n’est pas ouverte au paiement (brouillon, soldée ou annulée).`,
      );
    }
    const balance = invoice.total - invoice.paidAmount - invoice.creditedAmount;
    if (amount > balance) {
      throw conflict(
        'ALLOCATION_EXCEEDS_BALANCE',
        `L’affectation (${amount} FCFA) dépasse le reste dû de la facture ${invoice.number} (${balance} FCFA).`,
      );
    }
    const payment = await tx.payment.findFirst({ where: { id: paymentId } });
    if (!payment) throw notFound('Paiement introuvable.');
    if (payment.studentId !== invoice.studentId) {
      throw conflict('INVOICE_NOT_PAYABLE', 'Cette facture concerne un autre étudiant.');
    }
    if (amount > availableCredit(payment)) {
      throw conflict(
        'ALLOCATION_EXCEEDS_PAYMENT',
        `Le paiement ${payment.reference} n’a plus que ${availableCredit(payment)} FCFA disponibles.`,
      );
    }
    await this.repository.createAllocation(tx, {
      institutionId: currentInstitutionId(),
      paymentId,
      invoiceId,
      amount,
      reason,
      createdById: currentUserId(),
    });
    await this.repository.updatePayment(tx, paymentId, {
      allocatedAmount: payment.allocatedAmount + amount,
    });
    const paid = invoice.paidAmount + amount;
    const status = settledStatus(invoice.total, paid, invoice.creditedAmount);
    await this.repository.updateInvoice(tx, invoiceId, {
      paidAmount: paid,
      status,
      updatedById: currentUserId(),
    });
    if (status === 'paid') {
      await this.events.publish(tx, FinanceEvents.invoicePaid, {
        invoiceId,
        number: invoice.number,
        studentId: invoice.studentId,
      });
    }
  }

  /**
   * Libère `amount` déjà payé sur une facture verrouillée (avoir sur une facture réglée) : les paiements les plus
   * récents d'abord, la part libérée redevient leur trop-perçu. Renvoie le nouveau payé de la facture ;
   * l'appelant met le statut à jour.
   */
  async releaseFromInvoice(
    tx: Tx,
    invoiceId: string,
    amount: bigint,
    reason: string,
  ): Promise<bigint> {
    const shares = await this.repository.invoiceShares(tx, invoiceId);
    const plan = planRelease(shares, amount);
    for (const part of plan) {
      await this.repository.lockPayment(tx, part.paymentId);
      const payment = await tx.payment.findFirstOrThrow({ where: { id: part.paymentId } });
      await this.repository.createAllocation(tx, {
        institutionId: currentInstitutionId(),
        paymentId: part.paymentId,
        invoiceId,
        amount: -part.amount,
        reason,
        createdById: currentUserId(),
      });
      await this.repository.updatePayment(tx, part.paymentId, {
        allocatedAmount: payment.allocatedAmount - part.amount,
      });
    }
    const invoice = await tx.invoice.findFirstOrThrow({ where: { id: invoiceId } });
    const paid = invoice.paidAmount - amount;
    await this.repository.updateInvoice(tx, invoiceId, { paidAmount: paid });
    return paid;
  }

  /**
   * Libère toutes les affectations d'un paiement (annulation). L'appelant a verrouillé les factures concernées
   * puis le paiement. Les factures retrouvent leur reste dû.
   */
  async releasePayment(tx: Tx, paymentId: string, reason: string): Promise<void> {
    const nets = await this.repository.paymentNets(tx, paymentId);
    for (const { invoiceId, net } of nets) {
      await this.repository.createAllocation(tx, {
        institutionId: currentInstitutionId(),
        paymentId,
        invoiceId,
        amount: -net,
        reason,
        createdById: currentUserId(),
      });
      const invoice = await tx.invoice.findFirstOrThrow({ where: { id: invoiceId } });
      const paid = invoice.paidAmount - net;
      await this.repository.updateInvoice(tx, invoiceId, {
        paidAmount: paid,
        status:
          invoice.status === 'cancelled'
            ? 'cancelled'
            : settledStatus(invoice.total, paid, invoice.creditedAmount),
        updatedById: currentUserId(),
      });
    }
    await this.repository.updatePayment(tx, paymentId, { allocatedAmount: 0n });
  }

  /** Trop-perçu disponible d'un étudiant (somme sur ses paiements valides). */
  async studentCredit(studentId: string): Promise<bigint> {
    const payments = await this.repository.studentPayments(studentId);
    return payments.reduce((s, p) => s + availableCredit(p), 0n);
  }
}
