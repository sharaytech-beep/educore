import { HttpStatus, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import {
  PAYMENT_CHANNEL_LABELS,
  PAYMENT_METHOD_KIND_LABELS,
  PAYMENT_STATUS_LABELS,
  type AllocateCreditInput,
  type CancelPaymentInput,
  type PaginatedResult,
  type PaymentDetail,
  type PaymentDto,
  type PaymentInput,
  type PaymentListQuery,
  type PaymentMethodDto,
  type PaymentMethodInput,
  type PaymentMethodKind,
} from '@educore/validation';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { MAX_EXPORT_ROWS } from '../../core/export/xlsx';
import { PaymentProviders } from '../../integrations/payments/payment-providers';
import type { GeneratedDocument } from '../documents/document-generator';
import { DocumentsService, MAX_PDF_ROWS } from '../documents/documents.service';
import { DocumentRegistryService } from '../documents/registry.service';
import { NumberingService } from '../institution/numbering.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { AllocationLedger } from './allocation.ledger';
import { FinanceSetupService } from './finance-setup.service';
import { fullName, isoDate, todayIso } from './finance.mapper';
import { FinanceAudit, FinanceEvents, FinancePermissions as P } from './finance.permissions';
import { scheduleState } from './finance.rules';
import { paymentDto, refundDto } from './payments.mapper';
import { PaymentsRepository, type PaymentDetailRow } from './payments.repository';
import { availableCredit, checkAllocations, planAllocation } from './payments.rules';
import { PAYMENT_TEMPLATES, type ReceiptPdfData } from './payments.templates';

type Tx = TenantTransactionClient;

/** Modes créés d'office dans chaque établissement. */
const SYSTEM_METHODS: { kind: PaymentMethodKind; requiresReference: boolean }[] = [
  { kind: 'cash', requiresReference: false },
  { kind: 'bank_transfer', requiresReference: true },
  { kind: 'check', requiresReference: true },
  { kind: 'wave', requiresReference: true },
  { kind: 'orange_money', requiresReference: true },
  { kind: 'free_money', requiresReference: true },
];

const SORT = ['createdAt', 'paidOn', 'reference', 'amount'] as const;

export interface RecordPaymentData {
  studentId: string;
  methodId: string;
  channel: 'counter' | 'online' | 'declared';
  amount: bigint;
  paidOn: string;
  externalReference: string | null;
  payerName: string | null;
  notes: string | null;
  /** Affectations choisies ; null : affectation automatique (échéances les plus anciennes d'abord). */
  allocations: { invoiceId: string; amount: bigint }[] | null;
  /** Factures que l'affectation automatique peut régler (paiement en ligne d'une facture précise). */
  onlyInvoiceIds?: string[];
  cashSessionId: string | null;
  intentId?: string | null;
  createdById: string | null;
}

/**
 * Paiements (module 15) : enregistrement au guichet ou en ligne, affectation aux factures dans la limite du reste
 * dû (verrous de ligne), trop-perçu, reçu numéroté vérifiable par QR, annulation motivée (jamais de suppression).
 * Contrat public : `PaymentsService.recordIn` (paiement en ligne).
 */
@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly repository: PaymentsRepository,
    private readonly ledger: AllocationLedger,
    private readonly setup: FinanceSetupService,
    private readonly numbering: NumberingService,
    private readonly students: StudentsService,
    private readonly documents: DocumentsService,
    private readonly registry: DocumentRegistryService,
    private readonly providers: PaymentProviders,
    private readonly access: TeachersAccess,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    for (const template of PAYMENT_TEMPLATES) this.documents.register(template);
  }

  // ─── Portée ───

  /** Personnel (lecture complète) ou étudiants liés au compte (étudiant, tuteur). */
  async scope(): Promise<{ staff: true } | { staff: false; studentIds: string[] }> {
    if (await this.access.hasFull(P.paymentRead)) return { staff: true };
    const userId = currentUserId();
    return {
      staff: false,
      studentIds: userId ? await this.students.ownStudentIds(userId, 'finance') : [],
    };
  }

  private async visible(id: string): Promise<{ row: PaymentDetailRow; staff: boolean }> {
    const row = await this.repository.findPayment(id);
    if (!row) throw notFound('Paiement introuvable.');
    const scope = await this.scope();
    if (!scope.staff && !scope.studentIds.includes(row.studentId)) {
      throw notFound('Paiement introuvable.');
    }
    return { row, staff: scope.staff };
  }

  // ─── Modes de paiement ───

  private async ensureMethods(): Promise<void> {
    const existing = await this.repository.methods();
    const kinds = new Set(existing.filter((m) => m.isSystem).map((m) => m.kind));
    const missing = SYSTEM_METHODS.filter((m) => !kinds.has(m.kind));
    if (missing.length === 0) return;
    const institutionId = currentInstitutionId();
    await this.repository.tx((tx) =>
      this.repository.createMethods(
        tx,
        missing.map((m) => ({
          institutionId,
          kind: m.kind,
          label: PAYMENT_METHOD_KIND_LABELS[m.kind],
          requiresReference: m.requiresReference,
          isSystem: true,
        })),
      ),
    );
  }

  async methods(): Promise<PaymentMethodDto[]> {
    await this.ensureMethods();
    const rows = await this.repository.methods();
    return rows.map((m) => {
      const provider = this.providers.get(m.kind);
      return {
        id: m.id,
        kind: m.kind,
        label: m.label,
        requiresReference: m.requiresReference,
        isSystem: m.isSystem,
        active: m.active,
        instructions: m.instructions,
        online: provider ? provider.availability() : null,
      };
    });
  }

  async createMethod(input: PaymentMethodInput): Promise<PaymentMethodDto[]> {
    await this.repository.tx(async (tx) => {
      const row = await this.repository
        .createMethod(tx, {
          institutionId: currentInstitutionId(),
          kind: 'other',
          label: input.label,
          requiresReference: input.requiresReference,
          active: input.active,
          instructions: input.instructions ?? null,
          updatedById: currentUserId(),
        })
        .catch((e: unknown) => {
          throw duplicateLabel(e);
        });
      await this.audit.log(
        {
          action: FinanceAudit.paymentMethodCreated,
          entity: 'payment_method',
          entityId: row.id,
          after: input,
        },
        tx,
      );
    });
    return this.methods();
  }

  async updateMethod(id: string, input: PaymentMethodInput): Promise<PaymentMethodDto[]> {
    const row = await this.repository.findMethod(id);
    if (!row) throw notFound('Mode de paiement introuvable.');
    await this.repository.tx(async (tx) => {
      await this.repository
        .updateMethod(tx, id, {
          label: input.label,
          requiresReference: input.requiresReference,
          active: input.active,
          instructions: input.instructions ?? null,
          updatedById: currentUserId(),
        })
        .catch((e: unknown) => {
          throw duplicateLabel(e);
        });
      await this.audit.log(
        {
          action: FinanceAudit.paymentMethodUpdated,
          entity: 'payment_method',
          entityId: id,
          before: {
            label: row.label,
            active: row.active,
            requiresReference: row.requiresReference,
            instructions: row.instructions,
          },
          after: input,
        },
        tx,
      );
    });
    return this.methods();
  }

  // ─── Lecture ───

  private async listWhere(query: PaymentListQuery): Promise<Prisma.PaymentWhereInput> {
    const scope = await this.scope();
    const and: Prisma.PaymentWhereInput[] = [];
    if (!scope.staff) and.push({ studentId: { in: scope.studentIds } });
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.status) and.push({ status: query.status });
    if (query.channel) and.push({ channel: query.channel });
    if (query.methodId) and.push({ methodId: query.methodId });
    if (query.invoiceId) and.push({ allocations: { some: { invoiceId: query.invoiceId } } });
    if (query.from) and.push({ paidOn: { gte: fromIsoDate(query.from) } });
    if (query.to) and.push({ paidOn: { lte: fromIsoDate(query.to) } });
    if (query.q) {
      const q = query.q.trim();
      and.push({
        OR: [
          { reference: { contains: q, mode: 'insensitive' } },
          { externalReference: { contains: q, mode: 'insensitive' } },
          { payerName: { contains: q, mode: 'insensitive' } },
          { student: { lastName: { contains: q, mode: 'insensitive' } } },
          { student: { firstName: { contains: q, mode: 'insensitive' } } },
          { student: { matricule: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }
    return { AND: and };
  }

  async list(query: PaymentListQuery): Promise<PaginatedResult<PaymentDto>> {
    const where = await this.listWhere(query);
    const { skip, take } = skipTake(query);
    if (query.withCredit) {
      // Trop-perçu : comparaison entre colonnes, filtrée après lecture des paiements valides de la sélection.
      const all = (
        await this.repository.payments({ AND: [where, { status: 'valid' }] }, 0, MAX_EXPORT_ROWS, [
          { paidOn: 'desc' },
        ])
      )[0].filter((p) => availableCredit(p) > 0n);
      const names = await this.names(all.slice(skip, skip + take).map((p) => p.createdById));
      return paginated(
        all.slice(skip, skip + take).map((p) => paymentDto(p, names)),
        all.length,
        query,
      );
    }
    const [rows, total] = await this.repository.payments(
      where,
      skip,
      take,
      orderByFrom(query.sort, SORT, [{ createdAt: 'desc' }]),
    );
    const names = await this.names(rows.map((r) => r.createdById));
    return paginated(
      rows.map((r) => paymentDto(r, names)),
      total,
      query,
    );
  }

  async exportRows(query: PaymentListQuery, max = MAX_EXPORT_ROWS): Promise<PaymentDto[]> {
    const where = await this.listWhere(query);
    const [rows, total] = await this.repository.payments(
      where,
      0,
      max,
      orderByFrom(query.sort, SORT, [{ paidOn: 'desc' }]),
    );
    if (total > max) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'EXPORT_TOO_LARGE',
        `L’export est limité à ${max} lignes : affinez les filtres.`,
      );
    }
    const names = await this.names(rows.map((r) => r.createdById));
    return rows.map((r) => paymentDto(r, names));
  }

  async exportPdf(query: PaymentListQuery): Promise<GeneratedDocument> {
    const rows = await this.exportRows(query, MAX_PDF_ROWS);
    const valid = rows.filter((r) => r.status === 'valid');
    return this.documents.table({
      title: 'Paiements',
      subtitle: `${valid.length} paiement(s) valides — ${formatFcfa(valid.reduce((s, r) => s + r.amount, 0))}`,
      columns: ['Reçu', 'Date', 'Étudiant', 'Matricule', 'Mode', 'Canal', 'Montant', 'Statut'],
      rows: rows.map((r) => [
        r.reference,
        r.paidOn.split('-').reverse().join('/'),
        r.studentName,
        r.matricule,
        r.methodLabel,
        PAYMENT_CHANNEL_LABELS[r.channel],
        formatFcfa(r.amount),
        PAYMENT_STATUS_LABELS[r.status],
      ]),
      fileName: 'paiements.pdf',
    });
  }

  async get(id: string): Promise<PaymentDetail> {
    const { row, staff } = await this.visible(id);
    return this.detail(row, staff);
  }

  private async detail(row: PaymentDetailRow, staff: boolean): Promise<PaymentDetail> {
    const [names, canCancel, canCreate, canRefund, canApprove] = await Promise.all([
      this.names([
        row.createdById,
        row.cancelledById,
        ...row.refunds.flatMap((r) => [r.requestedById, r.decidedById, r.paidById]),
      ]),
      staff ? this.access.hasFull(P.paymentCancel) : false,
      staff ? this.access.hasFull(P.paymentCreate) : false,
      staff ? this.access.hasFull(P.refundRequest) : false,
      staff ? this.access.hasFull(P.refundApprove) : false,
    ]);
    const receipt = row.receiptDocumentId
      ? await this.registry.get(row.receiptDocumentId, null).catch(() => null)
      : null;
    const credit = availableCredit(row);
    const valid = row.status === 'valid';
    const viewer = { names, userId: currentUserId(), canApprove, canRequest: canRefund };
    return {
      ...paymentDto(row, names),
      notes: staff ? row.notes : null,
      cancelReason: row.cancelReason,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancelledBy: row.cancelledById ? (names.get(row.cancelledById) ?? null) : null,
      cashSessionId: staff ? row.cashSessionId : null,
      cashRegisterName: row.cashSession?.register.name ?? null,
      receiptNumber: receipt?.number ?? null,
      receiptVerificationUrl: receipt?.verificationUrl ?? null,
      allocations: row.allocations.map((a) => ({
        id: a.id,
        invoiceId: a.invoiceId,
        invoiceNumber: a.invoice.number,
        amount: Number(a.amount),
        reason: a.reason,
        createdAt: a.createdAt.toISOString(),
      })),
      refunds: staff ? row.refunds.map((r) => refundDto(r, viewer)) : [],
      can: {
        cancel: valid && canCancel && row.refundedAmount === 0n,
        allocate: valid && canCreate && credit > 0n,
        refund: valid && canRefund && credit > 0n,
      },
    };
  }

  // ─── Enregistrement ───

  /** Session de caisse ouverte du caissier connecté (paiement en espèces). */
  private async cashSessionFor(kind: PaymentMethodKind): Promise<string | null> {
    if (kind !== 'cash') return null;
    const userId = currentUserId();
    const session = userId ? await this.repository.openSessionOf(userId) : null;
    if (!session || !(await this.access.hasFull(P.cashOperate))) {
      throw conflict(
        'CASH_SESSION_REQUIRED',
        'Un paiement en espèces s’encaisse dans une caisse ouverte : ouvrez votre caisse (Finances › Caisse).',
      );
    }
    return session.id;
  }

  async create(input: PaymentInput): Promise<PaymentDetail> {
    await this.students.assertVisible(input.studentId, 'finance');
    await this.ensureMethods();
    const method = await this.repository.findMethod(input.methodId);
    if (!method || !method.active) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'Mode de paiement indisponible.',
        {
          fields: { methodId: 'Choisissez un mode de paiement actif.' },
        },
      );
    }
    if (method.requiresReference && !input.externalReference) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        `Indiquez la référence du ${method.label.toLowerCase()} (numéro de chèque, de virement ou de transaction).`,
        { fields: { externalReference: 'Référence obligatoire pour ce mode de paiement.' } },
      );
    }
    if (input.paidOn > todayIso()) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'La date du paiement ne peut pas être dans le futur.',
        { fields: { paidOn: 'Date future.' } },
      );
    }
    const cashSessionId = await this.cashSessionFor(method.kind);
    const id = await this.repository.tx((tx) =>
      this.recordIn(tx, {
        studentId: input.studentId,
        methodId: method.id,
        channel: 'counter',
        amount: BigInt(input.amount),
        paidOn: input.paidOn,
        externalReference: input.externalReference ?? null,
        payerName: input.payerName ?? null,
        notes: input.notes ?? null,
        allocations: input.allocations
          ? input.allocations.map((a) => ({ invoiceId: a.invoiceId, amount: BigInt(a.amount) }))
          : null,
        cashSessionId,
        createdById: currentUserId(),
      }),
    );
    await this.issueReceipt(id);
    return this.get(id);
  }

  /**
   * Enregistre un paiement dans la transaction de l'appelant : verrou des factures (ordre croissant), contrôle du
   * reste dû sous verrou, numéro de reçu, affectations, mouvement de caisse, audit et événement.
   */
  async recordIn(tx: Tx, data: RecordPaymentData): Promise<string> {
    const candidates = await this.repository.openInvoices(
      tx,
      data.studentId,
      data.allocations ? data.allocations.map((a) => a.invoiceId) : data.onlyInvoiceIds,
    );
    await this.repository.lockInvoices(
      tx,
      candidates.map((c) => c.id),
    );
    // Relu sous verrou : un paiement concurrent a pu régler une partie entre-temps.
    const open = await this.repository.openInvoices(
      tx,
      data.studentId,
      candidates.map((c) => c.id),
    );
    const today = todayIso();
    let allocations: { invoiceId: string; amount: bigint }[];
    if (data.allocations) {
      const balances = new Map(
        open.map((i) => [i.id, i.total - i.paidAmount - i.creditedAmount] as const),
      );
      const problem = checkAllocations(data.allocations, balances, data.amount);
      if (problem) throw conflict(problem.code, problem.message);
      allocations = data.allocations;
    } else {
      allocations = planAllocation(
        open.map((i) => {
          const states = scheduleState(
            i.installments.map((n) => ({ amount: n.amount, dueDate: isoDate(n.dueDate) })),
            i.paidAmount,
            i.creditedAmount,
            today,
          );
          const k = states.findIndex((s) => s.remaining > 0n);
          const due = k >= 0 ? i.installments[k]!.dueDate : (i.issueDate ?? i.createdAt);
          return {
            id: i.id,
            balance: i.total - i.paidAmount - i.creditedAmount,
            firstDueDate: isoDate(due),
            issuedAt: (i.issuedAt ?? i.createdAt).toISOString(),
          };
        }),
        data.amount,
      ).allocations;
    }
    const reference = await this.numbering.next('receipt', { client: tx });
    const payment = await this.repository.createPayment(tx, {
      institutionId: currentInstitutionId(),
      reference,
      studentId: data.studentId,
      methodId: data.methodId,
      channel: data.channel,
      amount: data.amount,
      paidOn: fromIsoDate(data.paidOn),
      externalReference: data.externalReference,
      payerName: data.payerName,
      notes: data.notes,
      cashSessionId: data.cashSessionId,
      intentId: data.intentId ?? null,
      createdById: data.createdById,
    });
    for (const a of allocations) {
      await this.ledger.allocate(tx, payment.id, a.invoiceId, a.amount);
    }
    if (data.cashSessionId) {
      await this.repository.createCashTransaction(tx, {
        institutionId: currentInstitutionId(),
        sessionId: data.cashSessionId,
        kind: 'receipt',
        reference,
        amount: data.amount,
        label: `Paiement ${reference}`,
        paymentId: payment.id,
        createdById: data.createdById,
      });
    }
    const allocated = allocations.reduce((s, a) => s + a.amount, 0n);
    await this.audit.log(
      {
        action: FinanceAudit.paymentRecorded,
        entity: 'payment',
        entityId: payment.id,
        after: {
          reference,
          studentId: data.studentId,
          amount: data.amount.toString(),
          channel: data.channel,
          allocations: allocations.map((a) => ({
            invoiceId: a.invoiceId,
            amount: a.amount.toString(),
          })),
          credit: (data.amount - allocated).toString(),
        },
      },
      tx,
    );
    // Reste dû de l'étudiant après ce paiement (variable {{solde}} des notifications, module 16).
    const remaining = (await this.repository.openInvoices(tx, data.studentId, undefined)).reduce(
      (s, i) => s + (i.total - i.paidAmount - i.creditedAmount),
      0n,
    );
    await this.events.publish(tx, FinanceEvents.paymentReceived, {
      paymentId: payment.id,
      reference,
      studentId: data.studentId,
      amount: data.amount.toString(),
      channel: data.channel,
      paidOn: data.paidOn,
      studentBalance: (remaining > 0n ? remaining : 0n).toString(),
    });
    return payment.id;
  }

  // ─── Reçu ───

  /** Émet le reçu (registre des documents, QR) ; un échec n'annule pas le paiement : il sera réémis à la lecture. */
  async issueReceipt(paymentId: string): Promise<void> {
    try {
      const row = await this.repository.findPayment(paymentId);
      if (!row || row.receiptDocumentId) return;
      const settings = await this.setup.settings();
      const [names, balances] = await Promise.all([
        this.names([row.createdById]),
        Promise.all(
          row.allocations.map((a) =>
            this.repository
              .tx((tx) => tx.invoice.findFirst({ where: { id: a.invoiceId } }))
              .then((i) => (i ? i.total - i.paidAmount - i.creditedAmount : 0n)),
          ),
        ),
      ]);
      const data: ReceiptPdfData = {
        reference: row.reference,
        paidOn: isoDate(row.paidOn),
        student: { name: fullName(row.student), matricule: row.student.matricule },
        payerName: row.payerName,
        amount: Number(row.amount),
        methodLabel: row.method.label,
        externalReference: row.externalReference,
        allocations: row.allocations
          .filter((a) => a.amount > 0n)
          .map((a, k) => ({
            invoiceNumber: a.invoice.number ?? '—',
            amount: Number(a.amount),
            balanceAfter: Number(balances[k] ?? 0n),
          })),
        credit: Number(row.amount - row.allocatedAmount),
        receivedBy: row.createdById ? (names.get(row.createdById) ?? null) : null,
        cashRegister: row.cashSession?.register.name ?? null,
        footer: settings.receiptFooter,
      };
      const issued = await this.documents.issue({
        template: 'finance.receipt',
        number: row.reference,
        data,
        studentId: row.studentId,
        holderName: fullName(row.student),
        fileName: `recu-${row.reference}.pdf`,
      });
      await this.repository.tx((tx) =>
        this.repository.updatePayment(tx, paymentId, { receiptDocumentId: issued.id }),
      );
    } catch (error) {
      this.logger.error(
        `Reçu du paiement ${paymentId} non émis : ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async receipt(id: string) {
    const { row } = await this.visible(id);
    if (row.status === 'cancelled' && !row.receiptDocumentId) {
      throw notFound('Ce paiement annulé n’a pas de reçu.');
    }
    if (!row.receiptDocumentId) await this.issueReceipt(id);
    const fresh = await this.repository.findPayment(id);
    if (!fresh?.receiptDocumentId) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'RECEIPT_UNAVAILABLE',
        'Le reçu n’a pas pu être généré : réessayez dans un instant.',
      );
    }
    return this.registry.file(fresh.receiptDocumentId, null);
  }

  // ─── Annulation ───

  async cancel(id: string, input: CancelPaymentInput): Promise<PaymentDetail> {
    const { row } = await this.visible(id);
    if (row.status !== 'valid') throw conflict('ALREADY_CANCELLED', 'Ce paiement est déjà annulé.');
    await this.repository.tx(async (tx) => {
      const nets = await this.repository.paymentNets(tx, id);
      await this.repository.lockInvoices(
        tx,
        nets.map((n) => n.invoiceId),
      );
      await this.repository.lockPayment(tx, id);
      const fresh = await tx.payment.findFirstOrThrow({ where: { id } });
      if (fresh.status !== 'valid') {
        throw conflict('ALREADY_CANCELLED', 'Ce paiement est déjà annulé.');
      }
      if (fresh.refundedAmount > 0n) {
        throw conflict(
          'PAYMENT_HAS_REFUNDS',
          'Un remboursement est demandé ou versé sur ce paiement : il ne peut plus être annulé.',
        );
      }
      if (fresh.cashSessionId) {
        const session = await tx.cashSession.findFirst({ where: { id: fresh.cashSessionId } });
        if (session?.status !== 'open') {
          throw conflict(
            'CASH_SESSION_CLOSED',
            'La caisse de ce paiement en espèces est clôturée : l’annulation n’est plus possible, passez par un remboursement.',
          );
        }
        await this.repository.createCashTransaction(tx, {
          institutionId: currentInstitutionId(),
          sessionId: fresh.cashSessionId,
          kind: 'reversal',
          reference: await this.numbering.next('cash_voucher', { client: tx }),
          amount: -fresh.amount,
          label: `Annulation du paiement ${fresh.reference}`,
          paymentId: id,
          createdById: currentUserId(),
        });
      }
      await this.ledger.releasePayment(tx, id, `Annulation du paiement ${fresh.reference}`);
      await this.repository.updatePayment(tx, id, {
        status: 'cancelled',
        cancelReason: input.reason,
        cancelledAt: new Date(),
        cancelledById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.paymentCancelled,
          entity: 'payment',
          entityId: id,
          before: { status: 'valid', amount: fresh.amount.toString(), reference: fresh.reference },
          after: { status: 'cancelled', reason: input.reason },
        },
        tx,
      );
      await this.events.publish(tx, FinanceEvents.paymentCancelled, {
        paymentId: id,
        reference: fresh.reference,
        studentId: fresh.studentId,
      });
    });
    if (row.receiptDocumentId) {
      await this.registry
        .revoke(row.receiptDocumentId, `Paiement annulé : ${input.reason}`)
        .catch(() => undefined);
    }
    return this.get(id);
  }

  // ─── Trop-perçu ───

  async allocateCredit(id: string, input: AllocateCreditInput): Promise<PaymentDetail> {
    const { row } = await this.visible(id);
    if (row.status !== 'valid') throw conflict('PAYMENT_CANCELLED', 'Ce paiement est annulé.');
    await this.repository.tx(async (tx) => {
      await this.repository.lockInvoices(tx, [input.invoiceId]);
      await this.repository.lockPayment(tx, id);
      await this.ledger.allocate(
        tx,
        id,
        input.invoiceId,
        BigInt(input.amount),
        'Affectation d’un trop-perçu',
      );
      await this.audit.log(
        {
          action: FinanceAudit.creditAllocated,
          entity: 'payment',
          entityId: id,
          after: { invoiceId: input.invoiceId, amount: String(input.amount) },
        },
        tx,
      );
    });
    return this.get(id);
  }

  // ─── Fiche étudiant, facture ───

  async studentPayments(studentId: string): Promise<PaymentDto[]> {
    const rows = await this.repository.studentPayments(studentId);
    const names = await this.names(rows.map((r) => r.createdById));
    return rows.map((r) => paymentDto(r, names));
  }

  private names(ids: (string | null | undefined)[]) {
    return this.repository.userNames(ids);
  }
}

function duplicateLabel(error: unknown): unknown {
  if (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === 'P2002'
  ) {
    return conflict('DUPLICATE_LABEL', 'Un mode de paiement porte déjà ce nom.');
  }
  return error;
}
