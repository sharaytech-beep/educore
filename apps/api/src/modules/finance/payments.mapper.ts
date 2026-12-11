import type {
  CashSessionDetail,
  CashSessionDto,
  PaymentDto,
  RefundDto,
  ReminderDto,
} from '@educore/validation';
import { fullName, isoDate } from './finance.mapper';
import type { PaymentRow, RefundRow, ReminderRow, SessionRow } from './payments.repository';
import { availableCredit, expectedCash } from './payments.rules';

type Names = Map<string, string>;
const name = (names: Names, id: string | null | undefined) => (id ? (names.get(id) ?? null) : null);

export function paymentDto(p: PaymentRow, names: Names): PaymentDto {
  return {
    id: p.id,
    reference: p.reference,
    status: p.status,
    channel: p.channel,
    studentId: p.studentId,
    studentName: fullName(p.student),
    matricule: p.student.matricule,
    methodId: p.methodId,
    methodLabel: p.method.label,
    methodKind: p.method.kind,
    amount: Number(p.amount),
    allocatedAmount: Number(p.allocatedAmount),
    refundedAmount: Number(p.refundedAmount),
    credit: Number(availableCredit(p)),
    paidOn: isoDate(p.paidOn),
    externalReference: p.externalReference,
    payerName: p.payerName,
    receivedBy: name(names, p.createdById),
    createdAt: p.createdAt.toISOString(),
    hasReceipt: !!p.receiptDocumentId,
  };
}

export interface RefundViewer {
  names: Names;
  userId: string | null;
  canApprove: boolean;
  canRequest: boolean;
}

export function refundDto(r: RefundRow, v: RefundViewer): RefundDto {
  return {
    id: r.id,
    status: r.status,
    studentId: r.studentId,
    studentName: fullName(r.student),
    paymentId: r.paymentId,
    paymentReference: r.payment.reference,
    amount: Number(r.amount),
    reason: r.reason,
    requestedBy: name(v.names, r.requestedById),
    requestedAt: r.createdAt.toISOString(),
    decidedBy: name(v.names, r.decidedById),
    decidedAt: r.decidedAt?.toISOString() ?? null,
    decisionNote: r.decisionNote,
    methodLabel: r.method?.label ?? null,
    payoutReference: r.payoutReference,
    paidAt: r.paidAt?.toISOString() ?? null,
    paidBy: name(v.names, r.paidById),
    can: {
      // Le demandeur ne valide pas sa propre demande.
      approve: r.status === 'pending' && v.canApprove && r.requestedById !== v.userId,
      pay: r.status === 'approved' && v.canRequest,
      cancel: (r.status === 'pending' || r.status === 'approved') && v.canRequest,
    },
  };
}

export function sessionDto(s: SessionRow, names: Names): CashSessionDto {
  const receipts = s.transactions.filter((t) => t.amount > 0n).reduce((a, t) => a + t.amount, 0n);
  const outflows = s.transactions.filter((t) => t.amount < 0n).reduce((a, t) => a - t.amount, 0n);
  const expected =
    s.status === 'closed' && s.expectedAmount !== null
      ? s.expectedAmount
      : expectedCash(
          s.openingFloat,
          s.transactions.map((t) => t.amount),
        );
  return {
    id: s.id,
    registerId: s.registerId,
    registerName: s.register.name,
    status: s.status,
    openingFloat: Number(s.openingFloat),
    openedAt: s.openedAt.toISOString(),
    openedBy: name(names, s.openedById),
    receipts: Number(receipts),
    expenses: Number(outflows),
    expectedAmount: Number(expected),
    countedAmount: s.countedAmount === null ? null : Number(s.countedAmount),
    difference: s.difference === null ? null : Number(s.difference),
    closingNote: s.closingNote,
    closedAt: s.closedAt?.toISOString() ?? null,
    closedBy: name(names, s.closedById),
  };
}

export function sessionDetail(
  s: SessionRow,
  names: Names,
  can: CashSessionDetail['can'],
): CashSessionDetail {
  return {
    ...sessionDto(s, names),
    transactions: s.transactions.map((t) => ({
      id: t.id,
      kind: t.kind,
      reference: t.reference,
      amount: Number(t.amount),
      label: t.label,
      category: t.category,
      paymentId: t.paymentId,
      createdAt: t.createdAt.toISOString(),
      createdBy: name(names, t.createdById),
    })),
    can,
  };
}

export function reminderDto(r: ReminderRow, names: Names): ReminderDto {
  return {
    id: r.id,
    kind: r.kind,
    stage: r.stage,
    studentId: r.studentId,
    studentName: fullName(r.student),
    invoiceNumber: r.invoice?.number ?? null,
    amountDue: Number(r.amountDue),
    channels: r.channels,
    recipients: r.recipients,
    message: r.message,
    sentAt: r.sentAt.toISOString(),
    sentBy: name(names, r.sentById),
  };
}
