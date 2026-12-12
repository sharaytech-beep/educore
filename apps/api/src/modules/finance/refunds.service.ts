import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  PaginatedResult,
  RefundDecisionInput,
  RefundDto,
  RefundInput,
  RefundListQuery,
  RefundPayInput,
  RefundRejectInput,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { NumberingService } from '../institution/numbering.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { FinanceAudit, FinanceEvents, FinancePermissions as P } from './finance.permissions';
import { refundDto } from './payments.mapper';
import { PaymentsRepository, type RefundRow } from './payments.repository';
import { availableCredit, expectedCash } from './payments.rules';

const SORT = ['createdAt', 'amount'] as const;

/**
 * Remboursements (module 15, D-65) : seulement un trop-perçu, réservé dès la demande ; validation par un second
 * responsable (finance.refund.approve, jamais le demandeur), puis versement (en espèces : depuis la caisse ouverte
 * du caissier). Aucune suppression : refus et annulations sont motivés.
 */
@Injectable()
export class RefundsService {
  constructor(
    private readonly repository: PaymentsRepository,
    private readonly numbering: NumberingService,
    private readonly students: StudentsService,
    private readonly access: TeachersAccess,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  private async viewer() {
    const [canApprove, canRequest] = await Promise.all([
      this.access.hasFull(P.refundApprove),
      this.access.hasFull(P.refundRequest),
    ]);
    return { canApprove, canRequest, userId: currentUserId() };
  }

  private async dtos(rows: RefundRow[]): Promise<RefundDto[]> {
    const [names, v] = await Promise.all([
      this.repository.userNames(rows.flatMap((r) => [r.requestedById, r.decidedById, r.paidById])),
      this.viewer(),
    ]);
    return rows.map((r) => refundDto(r, { ...v, names }));
  }

  async list(query: RefundListQuery): Promise<PaginatedResult<RefundDto>> {
    const and: Prisma.RefundWhereInput[] = [];
    if (query.status) and.push({ status: query.status });
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.q) {
      const q = query.q.trim();
      and.push({
        OR: [
          { payment: { reference: { contains: q, mode: 'insensitive' } } },
          { student: { lastName: { contains: q, mode: 'insensitive' } } },
          { student: { matricule: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.refunds(
      { AND: and },
      skip,
      take,
      orderByFrom(query.sort, SORT, [{ createdAt: 'desc' }]),
    );
    return paginated(await this.dtos(rows), total, query);
  }

  async get(id: string): Promise<RefundDto> {
    const row = await this.repository.findRefund(id);
    if (!row) throw notFound('Remboursement introuvable.');
    return (await this.dtos([row]))[0]!;
  }

  async request(input: RefundInput): Promise<RefundDto> {
    const payment = await this.repository.findPayment(input.paymentId);
    if (!payment) throw notFound('Paiement introuvable.');
    await this.students.assertVisible(payment.studentId, 'finance');
    const id = await this.repository.tx(async (tx) => {
      await this.repository.lockPayment(tx, payment.id);
      const fresh = await tx.payment.findFirstOrThrow({ where: { id: payment.id } });
      const credit = availableCredit(fresh);
      const amount = BigInt(input.amount);
      if (amount > credit) {
        throw conflict(
          'REFUND_EXCEEDS_CREDIT',
          credit === 0n
            ? 'Ce paiement n’a pas de trop-perçu à rembourser : seule une part non affectée se rembourse (un avoir sur la facture libère la part payée).'
            : `Le remboursement (${amount} FCFA) dépasse le trop-perçu disponible (${credit} FCFA).`,
        );
      }
      const refund = await this.repository.createRefund(tx, {
        institutionId: currentInstitutionId(),
        studentId: fresh.studentId,
        paymentId: fresh.id,
        amount,
        reason: input.reason,
        requestedById: currentUserId(),
      });
      // Réservation : le trop-perçu ne peut plus être affecté ni remboursé deux fois.
      await this.repository.updatePayment(tx, fresh.id, {
        refundedAmount: fresh.refundedAmount + amount,
      });
      await this.audit.log(
        {
          action: FinanceAudit.refundRequested,
          entity: 'refund',
          entityId: refund.id,
          after: { paymentId: fresh.id, amount: amount.toString(), reason: input.reason },
        },
        tx,
      );
      return refund.id;
    });
    return this.get(id);
  }

  async approve(id: string, input: RefundDecisionInput): Promise<RefundDto> {
    await this.repository.tx(async (tx) => {
      const row = await this.locked(tx, id, ['pending']);
      if (row.requestedById && row.requestedById === currentUserId()) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'SELF_APPROVAL',
          'Un remboursement est validé par un autre responsable que son demandeur.',
        );
      }
      await this.repository.updateRefund(tx, id, {
        status: 'approved',
        decidedById: currentUserId(),
        decidedAt: new Date(),
        decisionNote: input.note ?? null,
      });
      await this.audit.log(
        {
          action: FinanceAudit.refundApproved,
          entity: 'refund',
          entityId: id,
          before: { status: 'pending' },
          after: { status: 'approved', note: input.note ?? null },
        },
        tx,
      );
    });
    return this.get(id);
  }

  async reject(id: string, input: RefundRejectInput): Promise<RefundDto> {
    await this.end(id, 'rejected', input.note, ['pending']);
    return this.get(id);
  }

  async cancel(id: string, input: RefundRejectInput): Promise<RefundDto> {
    await this.end(id, 'cancelled', input.note, ['pending', 'approved']);
    return this.get(id);
  }

  async pay(id: string, input: RefundPayInput): Promise<RefundDto> {
    const method = await this.repository.findMethod(input.methodId);
    if (!method || !method.active) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'Mode de versement indisponible.',
        {
          fields: { methodId: 'Choisissez un mode actif.' },
        },
      );
    }
    if (method.requiresReference && !input.payoutReference) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'Indiquez la référence du versement.',
        { fields: { payoutReference: 'Référence obligatoire pour ce mode.' } },
      );
    }
    let sessionId: string | null = null;
    if (method.kind === 'cash') {
      const userId = currentUserId();
      const session = userId ? await this.repository.openSessionOf(userId) : null;
      if (!session || !(await this.access.hasFull(P.cashOperate))) {
        throw conflict(
          'CASH_SESSION_REQUIRED',
          'Un remboursement en espèces se verse depuis une caisse ouverte : ouvrez votre caisse.',
        );
      }
      sessionId = session.id;
    }
    await this.repository.tx(async (tx) => {
      const row = await this.locked(tx, id, ['approved']);
      if (sessionId) {
        await this.repository.lockSession(tx, sessionId);
        const movements = await this.repository.sessionMovements(tx, sessionId);
        const session = await tx.cashSession.findFirstOrThrow({ where: { id: sessionId } });
        const inHand = expectedCash(
          session.openingFloat,
          movements.map((m) => m.amount),
        );
        if (row.amount > inHand) {
          throw conflict(
            'CASH_INSUFFICIENT',
            `La caisse ne contient que ${inHand} FCFA : versement de ${row.amount} FCFA impossible.`,
          );
        }
        await this.repository.createCashTransaction(tx, {
          institutionId: currentInstitutionId(),
          sessionId,
          kind: 'refund',
          reference: await this.numbering.next('cash_voucher', { client: tx }),
          amount: -row.amount,
          label: `Remboursement — paiement ${row.payment.reference}`,
          refundId: id,
          createdById: currentUserId(),
        });
      }
      await this.repository.updateRefund(tx, id, {
        status: 'paid',
        methodId: method.id,
        payoutReference: input.payoutReference ?? null,
        paidAt: new Date(),
        paidById: currentUserId(),
        cashSessionId: sessionId,
      });
      await this.audit.log(
        {
          action: FinanceAudit.refundPaid,
          entity: 'refund',
          entityId: id,
          before: { status: 'approved' },
          after: {
            status: 'paid',
            method: method.label,
            payoutReference: input.payoutReference ?? null,
          },
        },
        tx,
      );
      await this.events.publish(tx, FinanceEvents.refundPaid, {
        refundId: id,
        studentId: row.studentId,
        amount: row.amount.toString(),
      });
    });
    return this.get(id);
  }

  private async locked(
    tx: Parameters<Parameters<PaymentsRepository['tx']>[0]>[0],
    id: string,
    statuses: RefundRow['status'][],
  ): Promise<RefundRow> {
    await this.repository.lockRefund(tx, id);
    const row = await this.repository.findRefund(id, tx);
    if (!row) throw notFound('Remboursement introuvable.');
    if (!statuses.includes(row.status)) {
      throw conflict(
        'REFUND_STATE',
        'Ce remboursement n’est plus dans un état qui permet cette action.',
      );
    }
    return row;
  }

  /** Refus ou annulation : la réservation du trop-perçu est levée. */
  private async end(
    id: string,
    status: 'rejected' | 'cancelled',
    note: string,
    from: RefundRow['status'][],
  ): Promise<void> {
    await this.repository.tx(async (tx) => {
      const first = await this.repository.findRefund(id, tx);
      if (!first) throw notFound('Remboursement introuvable.');
      await this.repository.lockPayment(tx, first.paymentId);
      const row = await this.locked(tx, id, from);
      const payment = await tx.payment.findFirstOrThrow({ where: { id: row.paymentId } });
      await this.repository.updateRefund(tx, id, {
        status,
        decidedById: row.decidedById ?? currentUserId(),
        decidedAt: row.decidedAt ?? new Date(),
        decisionNote: note,
      });
      await this.repository.updatePayment(tx, row.paymentId, {
        refundedAmount: payment.refundedAmount - row.amount,
      });
      await this.audit.log(
        {
          action:
            status === 'rejected' ? FinanceAudit.refundRejected : FinanceAudit.refundCancelled,
          entity: 'refund',
          entityId: id,
          before: { status: row.status },
          after: { status, note },
        },
        tx,
      );
    });
  }
}
