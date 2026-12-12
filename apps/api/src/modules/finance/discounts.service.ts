import { HttpStatus, Injectable } from '@nestjs/common';
import {
  DISCOUNT_KIND_LABELS,
  type DiscountDecisionInput,
  type DiscountDto,
  type DiscountInput,
  type DiscountListQuery,
  type DiscountRejectInput,
  type PaginatedResult,
} from '@educore/validation';
import type { Prisma, TenantTransactionClient } from '@educore/database';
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
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { FinanceSetupService } from './finance-setup.service';
import { addDays, discountDto, todayIso } from './finance.mapper';
import { FinanceAudit, FinancePermissions as P } from './finance.permissions';
import { FinanceRepository, type DiscountRow } from './finance.repository';
import { needsApproval, percentAmount, reduceTail } from './finance.rules';
import { InvoicesService } from './invoices.service';

type Tx = TenantTransactionClient;

const FILE_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Remises, bourses, exonérations et prises en charge (module 14, PRD §9.5). Chaque remise vise une facture et a un
 * justificatif. Sous le seuil des réglages, elle s'applique dès sa saisie ; au-delà, un second responsable la
 * valide (jamais le demandeur, D-61). Appliquée : ligne négative sur un brouillon, avoir sur une facture émise ;
 * une prise en charge facture en plus le tiers payeur.
 */
@Injectable()
export class DiscountsService {
  constructor(
    private readonly repository: FinanceRepository,
    private readonly setup: FinanceSetupService,
    private readonly invoices: InvoicesService,
    private readonly students: StudentsService,
    private readonly storage: StorageService,
    private readonly access: TeachersAccess,
    private readonly audit: AuditService,
  ) {}

  private async viewer() {
    const [settings, canApprove, canRequest] = await Promise.all([
      this.setup.settings(),
      this.access.hasFull(P.discountApprove),
      this.access.hasFull(P.discountRequest),
    ]);
    return {
      threshold: BigInt(settings.discountApprovalThreshold),
      userId: currentUserId(),
      canApprove,
      canRequest,
    };
  }

  private async dtos(rows: DiscountRow[]): Promise<DiscountDto[]> {
    const [v, names] = await Promise.all([
      this.viewer(),
      this.repository.userNames(rows.flatMap((r) => [r.requestedById, r.decidedById])),
    ]);
    return rows.map((r) => discountDto(r, { ...v, names }));
  }

  async list(query: DiscountListQuery): Promise<PaginatedResult<DiscountDto>> {
    const where: Prisma.DiscountWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.studentId ? { studentId: query.studentId } : {}),
      ...(query.q
        ? {
            OR: [
              { label: { contains: query.q, mode: 'insensitive' as const } },
              { student: { lastName: { contains: query.q, mode: 'insensitive' as const } } },
              { student: { matricule: { contains: query.q, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    };
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.discounts(
      where,
      skip,
      take,
      orderByFrom(query.sort, ['createdAt', 'amount'], [{ createdAt: 'desc' }]),
    );
    return paginated(await this.dtos(rows), total, query);
  }

  private async visible(id: string): Promise<DiscountRow> {
    const row = await this.repository.findDiscount(id);
    if (!row) throw notFound('Remise introuvable.');
    await this.students.assertVisible(row.studentId, 'finance');
    return row;
  }

  async get(id: string): Promise<DiscountDto> {
    const [dto] = await this.dtos([await this.visible(id)]);
    return dto!;
  }

  async file(id: string): Promise<StoredFileContent> {
    const row = await this.visible(id);
    const file = await this.storage.read(row.justificationFileId);
    if (!file) throw notFound('Justificatif introuvable.');
    return file;
  }

  async request(input: DiscountInput, upload: UploadedImage | undefined): Promise<DiscountDto> {
    const invoice = await this.repository.findInvoice(input.invoiceId);
    if (!invoice) throw notFound('Facture introuvable.');
    await this.students.assertVisible(invoice.studentId, 'finance');
    if (
      invoice.kind !== 'invoice' ||
      !['draft', 'issued', 'partially_paid'].includes(invoice.status)
    ) {
      throw conflict(
        'INVOICE_NOT_DISCOUNTABLE',
        'Une remise vise une facture en brouillon ou émise et non soldée.',
      );
    }
    const feeLines = invoice.lines.filter(
      (l) => l.kind === 'fee' && (!input.feeTypeId || l.feeTypeId === input.feeTypeId),
    );
    if (input.feeTypeId && feeLines.length === 0) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'FEE_TYPE_NOT_ON_INVOICE',
        'Ce type de frais ne figure pas sur la facture.',
      );
    }
    const base = feeLines.reduce((s, l) => s + l.amount, 0n);
    const rate = input.mode === 'percent' ? Math.round(input.rate! * 100) : null;
    const amount = rate !== null ? percentAmount(base, rate) : BigInt(input.amount!);
    if (amount <= 0n) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'DISCOUNT_ZERO',
        'La remise calculée est nulle.',
      );
    }
    const due =
      invoice.status === 'draft'
        ? invoice.total
        : invoice.total - invoice.paidAmount - invoice.creditedAmount;
    const available = due - (await this.repository.pendingDiscountTotal(invoice.id));
    if (amount > available || amount > base) {
      throw conflict(
        'DISCOUNT_EXCEEDS_BALANCE',
        `La remise (${amount} FCFA) dépasse ce qui reste dû sur la facture ou sur les frais visés (${available < base ? available : base} FCFA).`,
      );
    }
    if (input.thirdPartyId) {
      const tp = await this.repository.findThirdParty(input.thirdPartyId);
      if (!tp || tp.archivedAt) throw notFound('Tiers payeur introuvable.');
    }
    const settings = await this.setup.settings();
    const pending = needsApproval(amount, BigInt(settings.discountApprovalThreshold));
    const file =
      upload && upload.size > 0
        ? await this.storage.saveDocument(upload, {
            purpose: 'discount_justification',
            formats: ['pdf', 'jpeg', 'png', 'webp'],
            maxBytes: FILE_MAX_BYTES,
          })
        : null;
    const actor = currentUserId();
    const id = await this.repository.tx(async (tx) => {
      const row = await this.repository.createDiscount(tx, {
        institutionId: currentInstitutionId(),
        kind: input.kind,
        studentId: invoice.studentId,
        invoiceId: invoice.id,
        feeTypeId: input.feeTypeId ?? null,
        mode: input.mode,
        rate,
        amount,
        thirdPartyId: input.thirdPartyId ?? null,
        label: input.label ?? DISCOUNT_KIND_LABELS[input.kind],
        justification: input.justification,
        justificationFileId: file?.id ?? null,
        status: 'pending',
        requestedById: actor,
      });
      await this.audit.log(
        {
          action: FinanceAudit.discountRequested,
          entity: 'discount',
          entityId: row.id,
          after: {
            kind: input.kind,
            invoiceId: invoice.id,
            amount: amount.toString(),
            rate,
            needsApproval: pending,
          },
        },
        tx,
      );
      if (!pending) await this.approveIn(tx, row.id, 'Montant sous le seuil de validation.');
      return row.id;
    });
    return this.get(id);
  }

  /** Applique une remise validée : ligne négative (brouillon) ou avoir (facture émise), puis facture au tiers. */
  private async approveIn(tx: Tx, id: string, note: string | null): Promise<void> {
    const discount = await this.repository.findDiscount(id, tx);
    if (!discount) throw notFound('Remise introuvable.');
    const invoice = await this.repository.findInvoice(discount.invoiceId, tx);
    if (!invoice) throw notFound('Facture introuvable.');
    const kindLabel = DISCOUNT_KIND_LABELS[discount.kind];
    const reason = discount.label === kindLabel ? kindLabel : `${kindLabel} : ${discount.label}`;
    if (invoice.status === 'draft') {
      await this.repository.lockInvoice(tx, invoice.id);
      if (discount.amount > invoice.total) {
        throw conflict('DISCOUNT_EXCEEDS_BALANCE', 'La remise dépasse le total du brouillon.');
      }
      await this.repository.addInvoiceLine(tx, {
        institutionId: invoice.institutionId,
        invoiceId: invoice.id,
        kind: 'discount',
        feeTypeId: discount.feeTypeId,
        label: reason.slice(0, 160),
        quantity: 1,
        unitAmount: -discount.amount,
        amount: -discount.amount,
        discountId: discount.id,
        sortOrder: invoice.lines.length,
      });
      const installments = reduceTail(
        invoice.installments.map((i) => ({ label: i.label, dueDate: i.dueDate, amount: i.amount })),
        discount.amount,
      );
      await this.repository.updateInvoice(tx, invoice.id, {
        total: invoice.total - discount.amount,
        updatedById: currentUserId(),
      });
      await this.repository.replaceInvoiceParts(
        tx,
        invoice.id,
        null,
        installments.map((i, k) => ({
          institutionId: invoice.institutionId,
          invoiceId: invoice.id,
          rank: k + 1,
          label: i.label,
          dueDate: i.dueDate,
          amount: i.amount,
        })),
      );
    } else {
      await this.invoices.creditIn(tx, invoice.id, discount.amount, reason, {
        discountId: discount.id,
        label: reason.slice(0, 160),
      });
    }
    if (discount.kind === 'sponsorship' && discount.thirdPartyId) {
      const settings = await this.setup.settings(tx);
      const third = await this.invoices.createIn(tx, {
        source: 'discount',
        studentId: discount.studentId,
        academicYearId: invoice.academicYearId,
        enrollmentId: null,
        thirdPartyId: discount.thirdPartyId,
        discountId: discount.id,
        label: `Prise en charge — ${discount.label}`,
        notes: null,
        lines: [
          {
            kind: 'fee',
            feeTypeId: discount.feeTypeId,
            label: `Prise en charge des frais de l’étudiant (facture ${invoice.number ?? 'en préparation'})`,
            quantity: 1,
            unitAmount: discount.amount,
            inInstallments: true,
          },
        ],
        installments: [
          {
            label: 'Paiement intégral',
            dueDate: addDays(todayIso(), settings.paymentTermDays),
            amount: discount.amount,
          },
        ],
      });
      await this.invoices.issueIn(tx, third);
    }
    const now = new Date();
    await this.repository.updateDiscount(tx, id, {
      status: 'approved',
      decidedById: currentUserId(),
      decidedAt: now,
      decisionNote: note,
      appliedAt: now,
    });
    await this.audit.log(
      {
        action: FinanceAudit.discountApproved,
        entity: 'discount',
        entityId: id,
        after: { amount: discount.amount.toString(), invoiceId: invoice.id, note },
      },
      tx,
    );
  }

  async approve(id: string, input: DiscountDecisionInput): Promise<DiscountDto> {
    const row = await this.visible(id);
    if (row.status !== 'pending')
      throw conflict('DISCOUNT_DECIDED', 'Cette remise est déjà traitée.');
    if (row.requestedById === currentUserId()) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'SELF_APPROVAL',
        'Une remise soumise à validation est validée par un autre responsable que son demandeur.',
      );
    }
    await this.repository.tx((tx) => this.approveIn(tx, id, input.note ?? null));
    return this.get(id);
  }

  private async close(
    id: string,
    status: 'rejected' | 'cancelled',
    note: string,
  ): Promise<DiscountDto> {
    const row = await this.visible(id);
    if (row.status !== 'pending')
      throw conflict('DISCOUNT_DECIDED', 'Cette remise est déjà traitée.');
    if (status === 'cancelled') {
      const own = row.requestedById === currentUserId();
      if (!own && !(await this.access.hasFull(P.discountApprove))) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'FORBIDDEN',
          'Seul le demandeur ou un responsable habilité annule une demande de remise.',
        );
      }
    }
    await this.repository.tx(async (tx) => {
      await this.repository.updateDiscount(tx, id, {
        status,
        decidedById: currentUserId(),
        decidedAt: new Date(),
        decisionNote: note,
      });
      await this.audit.log(
        {
          action:
            status === 'rejected' ? FinanceAudit.discountRejected : FinanceAudit.discountCancelled,
          entity: 'discount',
          entityId: id,
          before: { status: row.status },
          after: { status, note },
        },
        tx,
      );
    });
    return this.get(id);
  }

  reject(id: string, input: DiscountRejectInput): Promise<DiscountDto> {
    return this.close(id, 'rejected', input.note);
  }

  cancel(id: string, input: DiscountRejectInput): Promise<DiscountDto> {
    return this.close(id, 'cancelled', input.note);
  }
}
