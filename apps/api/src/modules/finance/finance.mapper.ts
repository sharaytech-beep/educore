import type { DiscountDto, InvoiceDto, InvoiceInstallmentDto } from '@educore/validation';
import type { DiscountRow, InvoiceRow } from './finance.repository';
import { displayStatus, needsApproval, scheduleState } from './finance.rules';

export const isoDate = (d: Date): string => d.toISOString().slice(0, 10);

/** Date du jour dans le fuseau de l'établissement par défaut (Africa/Dakar). */
export function todayIso(timeZone = 'Africa/Dakar'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return isoDate(d);
}

export const fullName = (s: { firstName: string; lastName: string }) =>
  `${s.lastName.toUpperCase()} ${s.firstName}`;

export function installmentsOf(r: InvoiceRow, today: string): InvoiceInstallmentDto[] {
  const states = scheduleState(
    r.installments.map((i) => ({ amount: i.amount, dueDate: isoDate(i.dueDate) })),
    r.paidAmount,
    r.creditedAmount,
    today,
  );
  return r.installments.map((i, k) => ({
    id: i.id,
    rank: i.rank,
    label: i.label,
    dueDate: isoDate(i.dueDate),
    amount: Number(i.amount),
    credited: Number(states[k]!.credited),
    paid: Number(states[k]!.paid),
    remaining: r.status === 'draft' || r.status === 'cancelled' ? 0 : Number(states[k]!.remaining),
    overdue: r.status !== 'draft' && r.status !== 'cancelled' && states[k]!.overdue,
  }));
}

export function invoiceDto(r: InvoiceRow, today: string): InvoiceDto {
  const installments = installmentsOf(r, today);
  const live = r.kind === 'invoice' && r.status !== 'draft' && r.status !== 'cancelled';
  const status =
    r.kind === 'invoice'
      ? displayStatus(
          r.status,
          installments.map((i) => ({
            credited: 0n,
            paid: 0n,
            remaining: BigInt(i.remaining),
            overdue: i.overdue,
          })),
        )
      : r.status;
  return {
    id: r.id,
    kind: r.kind,
    number: r.number,
    status,
    source: r.source,
    studentId: r.studentId,
    studentName: fullName(r.student),
    matricule: r.student.matricule,
    academicYearName: r.academicYear?.name ?? null,
    thirdPartyId: r.thirdPartyId,
    thirdPartyName: r.thirdParty?.name ?? null,
    label: r.label,
    issueDate: r.issueDate ? isoDate(r.issueDate) : null,
    total: Number(r.total),
    paidAmount: Number(r.paidAmount),
    creditedAmount: Number(r.creditedAmount),
    balance: live ? Number(r.total - r.paidAmount - r.creditedAmount) : 0,
    nextDueDate: live ? (installments.find((i) => i.remaining > 0)?.dueDate ?? null) : null,
    creditedInvoiceNumber: r.creditedInvoice?.number ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

export interface DiscountViewer {
  names: Map<string, string>;
  threshold: bigint;
  userId: string | null;
  canApprove: boolean;
  canRequest: boolean;
}

export function discountDto(r: DiscountRow, v: DiscountViewer): DiscountDto {
  const pending = r.status === 'pending';
  return {
    id: r.id,
    kind: r.kind,
    status: r.status,
    studentId: r.studentId,
    studentName: fullName(r.student),
    invoiceId: r.invoiceId,
    invoiceNumber: r.invoice.number,
    feeTypeName: r.feeType?.name ?? null,
    mode: r.mode,
    rate: r.rate === null ? null : r.rate / 100,
    amount: Number(r.amount),
    thirdPartyName: r.thirdParty?.name ?? null,
    label: r.label,
    justification: r.justification,
    hasFile: r.justificationFileId !== null,
    requestedBy: r.requestedById ? (v.names.get(r.requestedById) ?? null) : null,
    requestedAt: r.createdAt.toISOString(),
    decidedBy: r.decidedById ? (v.names.get(r.decidedById) ?? null) : null,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    decisionNote: r.decisionNote,
    needsApproval: needsApproval(r.amount, v.threshold),
    can: {
      approve: pending && v.canApprove && r.requestedById !== v.userId,
      cancel: pending && (v.canApprove || (v.canRequest && r.requestedById === v.userId)),
    },
  };
}
