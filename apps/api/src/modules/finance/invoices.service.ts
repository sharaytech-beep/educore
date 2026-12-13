import { HttpStatus, Injectable, type OnModuleInit } from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import {
  INVOICE_KIND_LABELS,
  INVOICE_STATUS_LABELS,
  type CancelInvoiceInput,
  type CreditNoteInput,
  type InvoiceDetail,
  type InvoiceDto,
  type InvoiceFromStructureInput,
  type InvoiceInput,
  type InvoiceListQuery,
  type PaginatedResult,
  type StudentFinanceDto,
  type UpdateInvoiceInput,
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
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import type { GeneratedDocument } from '../documents/document-generator';
import { DocumentsService, MAX_PDF_ROWS } from '../documents/documents.service';
import { MAX_EXPORT_ROWS } from '../../core/export/xlsx';
import { NumberingService } from '../institution/numbering.service';
import { StudentsService } from '../students/students.service';
import { StudentsEvents, type EnrollmentCreatedPayload } from '../students/students.events';
import { TeachersAccess } from '../teachers/teachers.access';
import { PaymentProviders } from '../../integrations/payments/payment-providers';
import { AllocationLedger } from './allocation.ledger';
import { FinanceSetupService } from './finance-setup.service';
import {
  addDays,
  discountDto,
  fullName,
  installmentsOf,
  invoiceDto,
  isoDate,
  todayIso,
} from './finance.mapper';
import {
  AUTO_INVOICE_CONSUMER,
  FinanceAudit,
  FinanceEvents,
  FinancePermissions as P,
} from './finance.permissions';
import { FinanceRepository, type InvoiceDetailRow } from './finance.repository';
import { buildSchedule, NOT_INVOICED_ENROLLMENTS, settledStatus } from './finance.rules';
import { FINANCE_TEMPLATES, type InvoicePdfData } from './finance.templates';
import { paymentDto } from './payments.mapper';
import { PaymentDeclarationsRepository } from './payment-declarations.repository';
import { PaymentsRepository } from './payments.repository';

type Tx = TenantTransactionClient;

export interface LineData {
  kind: 'fee' | 'discount' | 'credit';
  feeTypeId: string | null;
  label: string;
  quantity: number;
  unitAmount: bigint;
  inInstallments: boolean;
  discountId?: string | null;
}

export interface InvoiceData {
  kind?: 'invoice' | 'credit_note';
  source: 'enrollment' | 'manual' | 'discount';
  studentId: string;
  academicYearId: string | null;
  enrollmentId: string | null;
  structureId?: string | null;
  planName?: string | null;
  thirdPartyId: string | null;
  creditedInvoiceId?: string | null;
  discountId?: string | null;
  label: string | null;
  notes: string | null;
  reason?: string | null;
  lines: LineData[];
  installments: { label: string; dueDate: string; amount: bigint }[];
}

const STAFF_SORT = ['createdAt', 'issueDate', 'number', 'total'] as const;

/** Permission détenue dans l'établissement courant (quelle que soit sa portée). */
const holds = (permission: string) => !!currentContext().permissions?.has(permission);

const locked = () =>
  conflict(
    'INVOICE_LOCKED',
    'Facture émise : elle ne se modifie plus. Établissez un avoir puis une nouvelle facture.',
  );

/**
 * Facturation (module 14) : factures manuelles ou issues d'une grille, facturation automatique à l'inscription
 * (événement students.enrollment_created), émission numérotée sans trou, avoirs et annulations motivés.
 * Contrat public : `InvoicesService` (paiements du module 15).
 */
@Injectable()
export class InvoicesService implements OnModuleInit {
  constructor(
    private readonly repository: FinanceRepository,
    private readonly setup: FinanceSetupService,
    private readonly numbering: NumberingService,
    private readonly students: StudentsService,
    private readonly documents: DocumentsService,
    private readonly access: TeachersAccess,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
    private readonly ledger: AllocationLedger,
    private readonly payments: PaymentsRepository,
    private readonly providers: PaymentProviders,
    private readonly declarations: PaymentDeclarationsRepository,
  ) {}

  onModuleInit(): void {
    for (const template of FINANCE_TEMPLATES) this.documents.register(template);
    this.events.subscribe<EnrollmentCreatedPayload>(
      StudentsEvents.enrollmentCreated,
      AUTO_INVOICE_CONSUMER,
      (event, tx) => this.autoInvoice(event.payload, tx),
    );
  }

  // ─── Portée ───

  /** Personnel (lecture complète) ou étudiants liés au compte (étudiant, tuteur) : jamais les brouillons. */
  async scope(): Promise<{ staff: true } | { staff: false; studentIds: string[] }> {
    if (await this.access.hasFull(P.read)) return { staff: true };
    const userId = currentUserId();
    return {
      staff: false,
      studentIds: userId ? await this.students.ownStudentIds(userId, 'finance') : [],
    };
  }

  private async studentScope(studentId: string): Promise<boolean> {
    const scope = await this.scope();
    if (scope.staff) {
      await this.students.assertVisible(studentId, 'finance');
      return true;
    }
    if (!scope.studentIds.includes(studentId)) throw notFound('Étudiant introuvable.');
    return false;
  }

  // ─── Lecture ───

  private async listWhere(
    query: InvoiceListQuery,
    today: string,
  ): Promise<Prisma.InvoiceWhereInput> {
    const scope = await this.scope();
    const and: Prisma.InvoiceWhereInput[] = [];
    if (!scope.staff) and.push({ studentId: { in: scope.studentIds }, status: { not: 'draft' } });
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.academicYearId) and.push({ academicYearId: query.academicYearId });
    if (query.thirdPartyId) and.push({ thirdPartyId: query.thirdPartyId });
    if (query.kind) and.push({ kind: query.kind });
    if (query.q) {
      const q = { contains: query.q, mode: 'insensitive' as const };
      and.push({
        OR: [
          { number: q },
          { label: q },
          { student: { lastName: q } },
          { student: { firstName: q } },
          { student: { matricule: q } },
        ],
      });
    }
    if (query.status) {
      if (query.status === 'overdue') {
        and.push({ id: { in: await this.repository.overdueIds(today) } });
      } else if (query.status === 'issued' || query.status === 'partially_paid') {
        and.push({
          status: query.status,
          kind: 'invoice',
          id: { notIn: await this.repository.overdueIds(today) },
        });
      } else {
        and.push({ status: query.status });
      }
    }
    return { AND: and };
  }

  async list(query: InvoiceListQuery): Promise<PaginatedResult<InvoiceDto>> {
    const today = todayIso();
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.invoices(
      await this.listWhere(query, today),
      skip,
      take,
      orderByFrom(query.sort, STAFF_SORT, [{ createdAt: 'desc' }]),
    );
    return paginated(
      rows.map((r) => invoiceDto(r, today)),
      total,
      query,
    );
  }

  /** Lignes de l'export (Excel ou PDF) de la liste filtrée. */
  async exportRows(query: InvoiceListQuery, max = MAX_EXPORT_ROWS): Promise<InvoiceDto[]> {
    const today = todayIso();
    const [rows, total] = await this.repository.invoices(
      await this.listWhere(query, today),
      0,
      max,
      orderByFrom(query.sort, STAFF_SORT, [{ createdAt: 'desc' }]),
    );
    if (total > max) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'EXPORT_TOO_LARGE',
        `L'export est limité à ${max.toLocaleString('fr-SN')} lignes : précisez les filtres.`,
      );
    }
    return rows.map((r) => invoiceDto(r, today));
  }

  async exportPdf(query: InvoiceListQuery): Promise<GeneratedDocument> {
    const rows = await this.exportRows(query, MAX_PDF_ROWS);
    const fr = (d: string | null) => (d ? d.split('-').reverse().join('/') : '');
    return this.documents.table({
      title: 'Liste des factures',
      subtitle: query.status ? `Statut : ${INVOICE_STATUS_LABELS[query.status]}` : null,
      columns: [
        'Numéro',
        'Type',
        'Date',
        'Étudiant',
        'Matricule',
        'Payeur',
        'Total',
        'Reste dû',
        'Statut',
      ],
      rows: rows.map((r) => [
        r.number ?? 'Brouillon',
        INVOICE_KIND_LABELS[r.kind],
        fr(r.issueDate),
        r.studentName,
        r.matricule,
        r.thirdPartyName ?? 'Étudiant',
        formatFcfa(r.total),
        formatFcfa(r.balance),
        INVOICE_STATUS_LABELS[r.status],
      ]),
      fileName: 'factures.pdf',
    });
  }

  private async visibleInvoice(id: string): Promise<{ row: InvoiceDetailRow; staff: boolean }> {
    const row = await this.repository.findInvoice(id);
    if (!row) throw notFound('Facture introuvable.');
    const scope = await this.scope();
    if (!scope.staff && (!scope.studentIds.includes(row.studentId) || row.status === 'draft')) {
      throw notFound('Facture introuvable.');
    }
    return { row, staff: scope.staff };
  }

  async get(id: string): Promise<InvoiceDetail> {
    const { row, staff } = await this.visibleInvoice(id);
    return this.detail(row, staff);
  }

  private async detail(row: InvoiceDetailRow, staff: boolean): Promise<InvoiceDetail> {
    const today = todayIso();
    const base = invoiceDto(row, today);
    const [
      names,
      settings,
      canCreate,
      canCancel,
      canRequest,
      canApprove,
      canPay,
      canPayOnline,
      paid,
      declarable,
    ] = await Promise.all([
      this.repository.userNames([
        row.issuedById,
        row.createdById,
        ...row.discounts.flatMap((d) => [d.requestedById, d.decidedById]),
      ]),
      this.setup.settings(),
      staff ? this.access.hasFull(P.create) : false,
      staff ? this.access.hasFull(P.cancel) : false,
      staff ? this.access.hasFull(P.discountRequest) : false,
      staff ? this.access.hasFull(P.discountApprove) : false,
      staff ? this.access.hasFull(P.paymentCreate) : false,
      staff ? false : holds(P.payOnline),
      this.payments.invoicePayments(row.id),
      staff ? Promise.resolve([]) : this.declarations.declarableMethods(),
    ]);
    const isInvoice = row.kind === 'invoice';
    const open = isInvoice && (row.status === 'issued' || row.status === 'partially_paid');
    const balance = row.total - row.paidAmount - row.creditedAmount;
    const viewer = {
      names,
      threshold: BigInt(settings.discountApprovalThreshold),
      userId: currentUserId(),
      canApprove,
      canRequest,
    };
    return {
      ...base,
      enrollmentId: row.enrollmentId,
      academicYearId: row.academicYearId,
      structureId: row.structureId,
      structureName: row.structure?.name ?? null,
      planName: row.planName,
      notes: row.notes,
      reason: row.reason,
      cancelReason: row.cancelReason,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      issuedAt: row.issuedAt?.toISOString() ?? null,
      issuedBy: row.issuedById ? (names.get(row.issuedById) ?? null) : null,
      createdBy: row.createdById ? (names.get(row.createdById) ?? null) : null,
      lines: row.lines.map((l) => ({
        id: l.id,
        kind: l.kind,
        feeTypeId: l.feeTypeId,
        feeTypeName: l.feeType?.name ?? null,
        label: l.label,
        quantity: l.quantity,
        unitAmount: Number(l.unitAmount),
        amount: Number(l.amount),
        inInstallments: l.inInstallments,
      })),
      installments: installmentsOf(row, today),
      creditNotes: row.creditNotes.map((c) => ({
        id: c.id,
        number: c.number,
        total: Number(c.total),
        reason: c.reason,
        issueDate: c.issueDate ? isoDate(c.issueDate) : null,
      })),
      discounts: staff ? row.discounts.map((d) => discountDto(d, viewer)) : [],
      payments: paid.map((p) => ({
        paymentId: p.payment.id,
        reference: p.payment.reference,
        paidOn: isoDate(p.payment.paidOn),
        methodLabel: p.payment.method.label,
        amount: Number(p.amount),
      })),
      can: {
        edit: row.status === 'draft' && canCreate,
        issue: row.status === 'draft' && canCreate,
        cancel:
          isInvoice && canCancel && (row.status === 'draft' || (open && row.paidAmount === 0n)),
        // Module 15 : un avoir peut porter sur une facture réglée ; il libère alors la part payée en trop-perçu.
        creditNote:
          isInvoice &&
          (open || row.status === 'paid') &&
          row.total - row.creditedAmount > 0n &&
          canCancel,
        discount: isInvoice && (row.status === 'draft' || open) && balance > 0n && canRequest,
        pay: open && balance > 0n && canPay,
        payOnline:
          open &&
          balance > 0n &&
          canPayOnline &&
          this.providers.all().some((p) => p.availability().available),
        declarePayment: open && balance > 0n && canPayOnline && declarable.length > 0,
      },
    };
  }

  // ─── Création ───

  private lineRows(institutionId: string, invoiceId: string, lines: LineData[]) {
    return lines.map((l, k) => ({
      institutionId,
      invoiceId,
      kind: l.kind,
      feeTypeId: l.feeTypeId,
      label: l.label,
      quantity: l.quantity,
      unitAmount: l.unitAmount,
      amount: l.unitAmount * BigInt(l.quantity),
      inInstallments: l.inInstallments,
      discountId: l.discountId ?? null,
      sortOrder: k,
    }));
  }

  private installmentRows(
    institutionId: string,
    invoiceId: string,
    data: InvoiceData['installments'],
  ) {
    return data.map((i, k) => ({
      institutionId,
      invoiceId,
      rank: k + 1,
      label: i.label,
      dueDate: fromIsoDate(i.dueDate),
      amount: i.amount,
    }));
  }

  private static total(lines: LineData[]): bigint {
    return lines.reduce((s, l) => s + l.unitAmount * BigInt(l.quantity), 0n);
  }

  private static checkSchedule(total: bigint, installments: InvoiceData['installments']): void {
    const sum = installments.reduce((s, i) => s + i.amount, 0n);
    if (sum !== total) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'INSTALLMENTS_MISMATCH',
        `Le total des échéances (${sum} FCFA) doit égaler le total de la facture (${total} FCFA).`,
      );
    }
  }

  /** Crée un brouillon avec ses lignes et son échéancier ; renvoie son identifiant. */
  async createIn(tx: Tx, data: InvoiceData): Promise<string> {
    const institutionId = currentInstitutionId();
    const total = InvoicesService.total(data.lines);
    if (total < 0n) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'NEGATIVE_TOTAL',
        'Le total ne peut pas être négatif.',
      );
    }
    if ((data.kind ?? 'invoice') === 'invoice')
      InvoicesService.checkSchedule(total, data.installments);
    const row = await this.repository.createInvoice(tx, {
      institutionId,
      kind: data.kind ?? 'invoice',
      source: data.source,
      studentId: data.studentId,
      academicYearId: data.academicYearId,
      enrollmentId: data.enrollmentId,
      structureId: data.structureId ?? null,
      planName: data.planName ?? null,
      thirdPartyId: data.thirdPartyId,
      creditedInvoiceId: data.creditedInvoiceId ?? null,
      discountId: data.discountId ?? null,
      label: data.label,
      notes: data.notes,
      reason: data.reason ?? null,
      total,
      createdById: currentUserId(),
    });
    await this.repository.replaceInvoiceParts(
      tx,
      row.id,
      this.lineRows(institutionId, row.id, data.lines),
      this.installmentRows(institutionId, row.id, data.installments),
    );
    await this.audit.log(
      {
        action: FinanceAudit.invoiceCreated,
        entity: 'invoice',
        entityId: row.id,
        after: {
          kind: row.kind,
          source: data.source,
          studentId: data.studentId,
          total: total.toString(),
        },
      },
      tx,
    );
    return row.id;
  }

  /** Émission : numéro de la séquence (sans trou : attribué dans la transaction), date, verrouillage. */
  async issueIn(tx: Tx, id: string): Promise<void> {
    await this.repository.lockInvoice(tx, id);
    const row = await this.repository.findInvoice(id, tx);
    if (!row) throw notFound('Facture introuvable.');
    if (row.status !== 'draft') throw conflict('ALREADY_ISSUED', 'Cette facture est déjà émise.');
    if (row.total <= 0n) {
      throw conflict('INVOICE_EMPTY', 'Une facture d’un montant nul ne s’émet pas.');
    }
    if (row.kind === 'invoice') {
      InvoicesService.checkSchedule(
        row.total,
        row.installments.map((i) => ({
          label: i.label,
          dueDate: isoDate(i.dueDate),
          amount: i.amount,
        })),
      );
    }
    const number = await this.numbering.next(
      row.kind === 'credit_note' ? 'credit_note' : 'invoice',
      {
        client: tx,
      },
    );
    const today = todayIso();
    await this.repository.updateInvoice(tx, id, {
      status: 'issued',
      number,
      issueDate: fromIsoDate(today),
      issuedAt: new Date(),
      issuedById: currentUserId(),
      updatedById: currentUserId(),
    });
    await this.audit.log(
      {
        action:
          row.kind === 'credit_note' ? FinanceAudit.creditNoteIssued : FinanceAudit.invoiceIssued,
        entity: 'invoice',
        entityId: id,
        after: { number, total: row.total.toString(), studentId: row.studentId },
      },
      tx,
    );
    await this.events.publish(
      tx,
      row.kind === 'credit_note' ? FinanceEvents.creditNoteIssued : FinanceEvents.invoiceIssued,
      {
        invoiceId: id,
        number,
        studentId: row.studentId,
        thirdPartyId: row.thirdPartyId,
        total: Number(row.total),
      },
    );
  }

  private async manualData(
    input: UpdateInvoiceInput & { studentId: string },
  ): Promise<InvoiceData> {
    await this.students.assertVisible(input.studentId, 'finance');
    let academicYearId = input.academicYearId ?? null;
    if (input.enrollmentId) {
      const enrollment = await this.repository.enrollment(input.enrollmentId);
      if (!enrollment || enrollment.studentId !== input.studentId) {
        throw notFound('Inscription introuvable.');
      }
      academicYearId = enrollment.academicYearId;
    }
    if (academicYearId && !(await this.repository.academicYear(academicYearId))) {
      throw notFound('Année académique introuvable.');
    }
    if (input.thirdPartyId) {
      const tp = await this.repository.findThirdParty(input.thirdPartyId);
      if (!tp || tp.archivedAt) throw notFound('Tiers payeur introuvable.');
    }
    const ids = [...new Set(input.lines.map((l) => l.feeTypeId).filter((v): v is string => !!v))];
    if (ids.length) {
      const types = await this.repository.feeTypesByIds(ids);
      if (types.length !== ids.length) throw notFound('Type de frais introuvable.');
    }
    const lines: LineData[] = input.lines.map((l) => ({
      kind: 'fee',
      feeTypeId: l.feeTypeId ?? null,
      label: l.label,
      quantity: l.quantity,
      unitAmount: BigInt(l.unitAmount),
      inInstallments: l.inInstallments,
    }));
    const total = InvoicesService.total(lines);
    const settings = await this.setup.settings();
    const installments =
      input.installments && input.installments.length > 0
        ? input.installments.map((i, k) => ({
            label: i.label ?? `Échéance ${k + 1}`,
            dueDate: i.dueDate,
            amount: BigInt(i.amount),
          }))
        : [
            {
              label: 'Paiement intégral',
              dueDate: addDays(todayIso(), settings.paymentTermDays),
              amount: total,
            },
          ];
    return {
      source: 'manual',
      studentId: input.studentId,
      academicYearId,
      enrollmentId: input.enrollmentId ?? null,
      thirdPartyId: input.thirdPartyId ?? null,
      label: input.label ?? null,
      notes: input.notes ?? null,
      lines,
      installments,
    };
  }

  async create(input: InvoiceInput): Promise<InvoiceDetail> {
    const data = await this.manualData(input);
    const id = await this.repository.tx(async (tx) => {
      const created = await this.createIn(tx, data);
      if (input.issue) await this.issueIn(tx, created);
      return created;
    });
    return this.get(id);
  }

  async update(id: string, input: UpdateInvoiceInput): Promise<InvoiceDetail> {
    const row = await this.repository.findInvoice(id);
    if (!row) throw notFound('Facture introuvable.');
    if (row.status !== 'draft') throw locked();
    if (row.kind !== 'invoice' || row.source === 'discount') {
      throw conflict(
        'INVOICE_NOT_EDITABLE',
        'Ce document est établi automatiquement : il ne se modifie pas.',
      );
    }
    if (row.lines.some((l) => l.kind === 'discount')) {
      throw conflict(
        'INVOICE_HAS_DISCOUNTS',
        'Des remises sont déjà appliquées à ce brouillon : émettez-le, puis corrigez-le par un avoir.',
      );
    }
    const data = await this.manualData({ ...input, studentId: row.studentId });
    const institutionId = currentInstitutionId();
    await this.repository.tx(async (tx) => {
      await this.repository.updateInvoice(tx, id, {
        academicYearId: data.academicYearId,
        enrollmentId: data.enrollmentId,
        thirdPartyId: data.thirdPartyId,
        label: data.label,
        notes: data.notes,
        total: InvoicesService.total(data.lines),
        updatedById: currentUserId(),
      });
      await this.repository.replaceInvoiceParts(
        tx,
        id,
        this.lineRows(institutionId, id, data.lines),
        this.installmentRows(institutionId, id, data.installments),
      );
      await this.audit.log(
        {
          action: FinanceAudit.invoiceUpdated,
          entity: 'invoice',
          entityId: id,
          before: { total: row.total.toString() },
          after: { total: InvoicesService.total(data.lines).toString() },
        },
        tx,
      );
    });
    return this.get(id);
  }

  async issue(id: string): Promise<InvoiceDetail> {
    const row = await this.repository.findInvoice(id);
    if (!row) throw notFound('Facture introuvable.');
    await this.repository.tx((tx) => this.issueIn(tx, id));
    return this.get(id);
  }

  // ─── Facturation selon la grille ───

  private async structureData(
    enrollment: NonNullable<Awaited<ReturnType<FinanceRepository['enrollment']>>>,
    structureId: string | null | undefined,
    planId: string | null | undefined,
    tx?: Tx,
  ): Promise<InvoiceData | null> {
    let row;
    if (structureId) {
      row = await this.repository.findStructure(structureId, tx);
      if (!row || row.academicYearId !== enrollment.academicYearId) {
        throw notFound('Grille tarifaire introuvable pour l’année de cette inscription.');
      }
    } else {
      const [best] = await this.setup.candidates(
        enrollment.academicYearId,
        {
          programId: enrollment.programId,
          levelId: enrollment.levelId,
          category: enrollment.student.category,
          type: enrollment.type,
        },
        tx,
      );
      if (!best) return null;
      row = best.row;
    }
    const plan = this.setup.planSteps(row, planId);
    const lines: LineData[] = row.items.map((i) => ({
      kind: 'fee',
      feeTypeId: i.feeTypeId,
      label: i.label,
      quantity: 1,
      unitAmount: i.amount,
      inInstallments: i.inInstallments,
    }));
    return {
      source: 'enrollment',
      studentId: enrollment.studentId,
      academicYearId: enrollment.academicYearId,
      enrollmentId: enrollment.id,
      structureId: row.id,
      planName: plan.name,
      thirdPartyId: null,
      label: `${row.name} — ${row.academicYear.name}`,
      notes: null,
      lines,
      installments: buildSchedule(
        lines.map((l) => ({ amount: l.unitAmount, inInstallments: l.inInstallments })),
        plan.steps,
      ),
    };
  }

  async fromStructure(input: InvoiceFromStructureInput): Promise<InvoiceDetail> {
    const enrollment = await this.repository.enrollment(input.enrollmentId);
    if (!enrollment) throw notFound('Inscription introuvable.');
    await this.students.assertVisible(enrollment.studentId, 'finance');
    const existing = await this.repository.liveEnrollmentInvoice(enrollment.id);
    if (existing) {
      throw conflict(
        'ALREADY_INVOICED',
        `Cette inscription est déjà facturée${existing.number ? ` (${existing.number})` : ''}.`,
      );
    }
    const data = await this.structureData(enrollment, input.structureId, input.planId);
    if (!data) {
      throw conflict(
        'NO_FEE_STRUCTURE',
        'Aucune grille tarifaire active ne correspond à cette inscription : créez-en une ou facturez manuellement.',
      );
    }
    const id = await this.repository.tx(async (tx) => {
      const created = await this.createIn(tx, data);
      if (input.issue) await this.issueIn(tx, created);
      return created;
    });
    return this.get(id);
  }

  /** Abonné de students.enrollment_created : facture selon la grille la plus pertinente, s'il y en a une. */
  async autoInvoice(p: EnrollmentCreatedPayload, tx: Tx): Promise<void> {
    const settings = await this.setup.settings(tx);
    if (!settings.autoInvoice || NOT_INVOICED_ENROLLMENTS.includes(p.type)) return;
    if (await this.repository.liveEnrollmentInvoice(p.enrollmentId, tx)) return;
    const enrollment = await this.repository.enrollment(p.enrollmentId, tx);
    if (!enrollment || enrollment.status === 'cancelled') return;
    const data = await this.structureData(enrollment, null, null, tx);
    if (!data || data.installments.length === 0) return;
    const id = await this.createIn(tx, data);
    if (settings.autoIssue) await this.issueIn(tx, id);
  }

  // ─── Avoirs et annulations ───

  /**
   * Avoir sur une facture émise, dans la limite de son total non encore crédité. Au-delà du reste dû, l'avoir
   * libère la part payée (paiements les plus récents d'abord), qui devient un trop-perçu remboursable (D-64).
   * La facture passe « annulée » si l'avoir solde une facture sans paiement.
   */
  async creditIn(
    tx: Tx,
    invoiceId: string,
    amount: bigint,
    reason: string,
    options: { discountId?: string; label?: string } = {},
  ): Promise<string> {
    await this.repository.lockInvoice(tx, invoiceId);
    const row = await this.repository.findInvoice(invoiceId, tx);
    if (!row) throw notFound('Facture introuvable.');
    if (
      row.kind !== 'invoice' ||
      (row.status !== 'issued' && row.status !== 'partially_paid' && row.status !== 'paid')
    ) {
      throw conflict(
        'NOTHING_TO_CREDIT',
        'Seule une facture émise et non annulée peut recevoir un avoir.',
      );
    }
    const balance = row.total - row.paidAmount - row.creditedAmount;
    const creditable = row.total - row.creditedAmount;
    if (amount > creditable) {
      throw conflict(
        'CREDIT_EXCEEDS_BALANCE',
        `L’avoir (${amount} FCFA) dépasse le montant de la facture restant à créditer (${creditable} FCFA).`,
      );
    }
    const creditId = await this.createIn(tx, {
      kind: 'credit_note',
      source: options.discountId ? 'discount' : 'manual',
      studentId: row.studentId,
      academicYearId: row.academicYearId,
      enrollmentId: null,
      thirdPartyId: row.thirdPartyId,
      creditedInvoiceId: row.id,
      discountId: options.discountId ?? null,
      label: `Avoir sur la facture ${row.number}`,
      notes: null,
      reason,
      lines: [
        {
          kind: 'credit',
          feeTypeId: null,
          label: options.label ?? reason.slice(0, 160),
          quantity: 1,
          unitAmount: amount,
          inInstallments: true,
        },
      ],
      installments: [],
    });
    await this.issueIn(tx, creditId);
    const credited = row.creditedAmount + amount;
    const paid =
      amount > balance
        ? await this.ledger.releaseFromInvoice(
            tx,
            row.id,
            amount - balance,
            `Avoir sur la facture ${row.number}`,
          )
        : row.paidAmount;
    const status = settledStatus(row.total, paid, credited);
    await this.repository.updateInvoice(tx, row.id, {
      creditedAmount: credited,
      status,
      ...(status === 'cancelled'
        ? { cancelReason: reason, cancelledAt: new Date(), cancelledById: currentUserId() }
        : {}),
      updatedById: currentUserId(),
    });
    if (status === 'cancelled') {
      await this.events.publish(tx, FinanceEvents.invoiceCancelled, {
        invoiceId: row.id,
        number: row.number,
        studentId: row.studentId,
      });
    }
    return creditId;
  }

  async creditNote(id: string, input: CreditNoteInput): Promise<InvoiceDetail> {
    await this.visibleInvoice(id);
    const creditId = await this.repository.tx((tx) =>
      this.creditIn(tx, id, BigInt(input.amount), input.reason),
    );
    return this.get(creditId);
  }

  async cancel(id: string, input: CancelInvoiceInput): Promise<InvoiceDetail> {
    const { row } = await this.visibleInvoice(id);
    if (row.kind !== 'invoice') {
      throw conflict('CREDIT_NOTE_FINAL', 'Un avoir émis est définitif : il ne s’annule pas.');
    }
    if (row.status === 'cancelled')
      throw conflict('ALREADY_CANCELLED', 'Cette facture est déjà annulée.');
    if (row.paidAmount > 0n) {
      throw conflict(
        'INVOICE_HAS_PAYMENTS',
        'Des paiements sont affectés à cette facture : annulez-les d’abord, ou établissez un avoir pour le reste dû.',
      );
    }
    await this.repository.tx(async (tx) => {
      if (row.status === 'draft') {
        await this.repository.lockInvoice(tx, id);
        await this.repository.updateInvoice(tx, id, {
          status: 'cancelled',
          cancelReason: input.reason,
          cancelledAt: new Date(),
          cancelledById: currentUserId(),
          updatedById: currentUserId(),
        });
      } else {
        await this.creditIn(tx, id, row.total - row.creditedAmount, input.reason, {
          label: `Annulation de la facture ${row.number}`,
        });
      }
      await this.audit.log(
        {
          action: FinanceAudit.invoiceCancelled,
          entity: 'invoice',
          entityId: id,
          before: { status: row.status, number: row.number },
          after: { status: 'cancelled', reason: input.reason },
        },
        tx,
      );
    });
    return this.get(id);
  }

  // ─── Fiche étudiant ───

  async studentFinances(studentId: string): Promise<StudentFinanceDto> {
    const staff = await this.studentScope(studentId);
    const today = todayIso();
    const rows = await this.repository.studentInvoices(
      studentId,
      staff ? undefined : { not: 'draft' },
    );
    const invoices = rows.map((r) => invoiceDto(r, today));
    const live = rows.filter((r) => r.kind === 'invoice' && r.status !== 'draft');
    const sum = (f: (r: (typeof live)[number]) => bigint) => live.reduce((s, r) => s + f(r), 0n);
    const installments = live
      .filter((r) => r.status !== 'cancelled')
      .flatMap((r) =>
        installmentsOf(r, today).map((i) => ({ ...i, invoiceId: r.id, invoiceNumber: r.number })),
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    let discounts: StudentFinanceDto['discounts'] = [];
    if (staff) {
      const [rowsD, settings, canApprove, canRequest] = await Promise.all([
        this.repository.studentDiscounts(studentId),
        this.setup.settings(),
        this.access.hasFull(P.discountApprove),
        this.access.hasFull(P.discountRequest),
      ]);
      const names = await this.repository.userNames(
        rowsD.flatMap((d) => [d.requestedById, d.decidedById]),
      );
      const viewer = {
        names,
        threshold: BigInt(settings.discountApprovalThreshold),
        userId: currentUserId(),
        canApprove,
        canRequest,
      };
      discounts = rowsD.map((d) => discountDto(d, viewer));
    }
    const invoiced = sum((r) => r.total);
    const credited = sum((r) => r.creditedAmount);
    const paid = sum((r) => r.paidAmount);
    const seePayments = staff ? await this.access.hasFull(P.paymentRead) : holds(P.paymentRead);
    const paymentRows = seePayments ? await this.payments.studentPayments(studentId) : [];
    const names = await this.payments.userNames(paymentRows.map((p) => p.createdById));
    const credit = seePayments ? await this.ledger.studentCredit(studentId) : 0n;
    return {
      invoiced: Number(invoiced),
      credited: Number(credited),
      paid: Number(paid),
      balance: Number(invoiced - credited - paid),
      overdue: installments.filter((i) => i.overdue).reduce((s, i) => s + i.remaining, 0),
      credit: Number(credit),
      invoices,
      payments: paymentRows.map((p) => paymentDto(p, names)),
      installments,
      discounts,
    };
  }

  // ─── PDF ───

  async pdf(id: string): Promise<GeneratedDocument> {
    const { row } = await this.visibleInvoice(id);
    if (row.status === 'draft' && !(await this.access.hasFull(P.create))) {
      throw notFound('Facture introuvable.');
    }
    const [settings, student, payer] = await Promise.all([
      this.setup.settings(),
      this.repository.student(row.studentId),
      row.thirdPartyId ? this.repository.findThirdParty(row.thirdPartyId) : null,
    ]);
    const today = todayIso();
    const detail = invoiceDto(row, today);
    const data: InvoicePdfData = {
      kind: row.kind,
      number: row.number ?? 'BROUILLON',
      draft: row.status === 'draft',
      issueDate: detail.issueDate,
      status: detail.status,
      label: row.label,
      student: {
        name: student ? fullName(student) : detail.studentName,
        matricule: detail.matricule,
      },
      payer: payer
        ? {
            name: payer.name,
            contact: [payer.contactName, payer.phone, payer.email].filter(Boolean).join(' · '),
            address: payer.address,
          }
        : null,
      academicYear: detail.academicYearName,
      creditedNumber: detail.creditedInvoiceNumber,
      reason: row.reason,
      lines: row.lines.map((l) => ({
        label: l.label,
        quantity: l.quantity,
        unitAmount: l.unitAmount,
        amount: l.amount,
      })),
      installments: installmentsOf(row, today).map((i) => ({
        label: i.label,
        dueDate: i.dueDate,
        amount: BigInt(i.amount),
        remaining: BigInt(i.remaining),
      })),
      total: row.total,
      paid: row.paidAmount,
      credited: row.creditedAmount,
      balance: BigInt(detail.balance),
      footer: settings.invoiceFooter,
    };
    return this.documents.generate({
      template: 'finance.invoice',
      data,
      fileName: `${row.kind === 'credit_note' ? 'avoir' : 'facture'}-${row.number ?? 'brouillon'}.pdf`,
    });
  }
}
