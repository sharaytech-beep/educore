import { Injectable } from '@nestjs/common';
import { Prisma, type TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

const studentSelect = { select: { id: true, firstName: true, lastName: true, matricule: true } };

export const invoiceInclude = {
  student: studentSelect,
  academicYear: { select: { name: true } },
  thirdParty: { select: { name: true } },
  creditedInvoice: { select: { number: true } },
  installments: { orderBy: { rank: 'asc' as const } },
} satisfies Prisma.InvoiceInclude;
export type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

export const discountInclude = {
  student: studentSelect,
  invoice: { select: { number: true } },
  feeType: { select: { name: true } },
  thirdParty: { select: { name: true } },
} satisfies Prisma.DiscountInclude;
export type DiscountRow = Prisma.DiscountGetPayload<{ include: typeof discountInclude }>;

export const invoiceDetailInclude = {
  ...invoiceInclude,
  structure: { select: { name: true } },
  lines: {
    orderBy: { sortOrder: 'asc' as const },
    include: { feeType: { select: { name: true } } },
  },
  creditNotes: {
    where: { kind: 'credit_note' as const },
    orderBy: { createdAt: 'asc' as const },
    select: { id: true, number: true, total: true, reason: true, issueDate: true },
  },
  discounts: { orderBy: { createdAt: 'asc' as const }, include: discountInclude },
} satisfies Prisma.InvoiceInclude;
export type InvoiceDetailRow = Prisma.InvoiceGetPayload<{ include: typeof invoiceDetailInclude }>;

export const structureInclude = {
  academicYear: { select: { name: true } },
  program: { select: { name: true } },
  level: { select: { name: true } },
  items: {
    orderBy: { sortOrder: 'asc' as const },
    include: { feeType: { select: { name: true, category: true } } },
  },
  plans: { orderBy: { sortOrder: 'asc' as const } },
  _count: { select: { invoices: true } },
} satisfies Prisma.FeeStructureInclude;
export type StructureRow = Prisma.FeeStructureGetPayload<{ include: typeof structureInclude }>;

type Client = TenantTransactionClient;

/** Accès Prisma du module 14. */
@Injectable()
export class FinanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: Client) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  private c(tx?: Client) {
    return tx ?? this.prisma.db;
  }

  userNames(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return Promise.resolve(new Map<string, string>());
    return this.prisma.db.user
      .findMany({
        where: { id: { in: unique } },
        select: { id: true, firstName: true, lastName: true },
      })
      .then((rows) => new Map(rows.map((u) => [u.id, `${u.firstName} ${u.lastName}`])));
  }

  // ─── Réglages ───

  settings(tx?: Client) {
    return this.c(tx).financeSettings.findFirst();
  }

  saveSettings(
    tx: Client,
    institutionId: string,
    data: Omit<Prisma.FinanceSettingsUncheckedCreateInput, 'institutionId'>,
  ) {
    return tx.financeSettings.upsert({
      where: { institutionId },
      create: { institutionId, ...data },
      update: data,
    });
  }

  // ─── Types de frais ───

  feeTypes(tx?: Client) {
    return this.c(tx).feeType.findMany({ orderBy: [{ isSystem: 'desc' }, { name: 'asc' }] });
  }

  createFeeTypes(tx: Client, rows: Prisma.FeeTypeCreateManyInput[]) {
    return tx.feeType.createMany({ data: rows, skipDuplicates: true });
  }

  findFeeType(id: string) {
    return this.prisma.db.feeType.findFirst({ where: { id } });
  }

  feeTypesByIds(ids: string[], tx?: Client) {
    return this.c(tx).feeType.findMany({ where: { id: { in: ids } } });
  }

  createFeeType(tx: Client, data: Prisma.FeeTypeUncheckedCreateInput) {
    return tx.feeType.create({ data });
  }

  updateFeeType(tx: Client, id: string, data: Prisma.FeeTypeUncheckedUpdateInput) {
    return tx.feeType.update({ where: { id }, data });
  }

  // ─── Grilles ───

  structures(where: Prisma.FeeStructureWhereInput, skip: number, take: number, orderBy: object[]) {
    const full = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.feeStructure.findMany({
        where: full,
        include: structureInclude,
        skip,
        take,
        orderBy: orderBy as Prisma.FeeStructureOrderByWithRelationInput[],
      }),
      this.prisma.db.feeStructure.count({ where: full }),
    ]);
  }

  findStructure(id: string, tx?: Client) {
    return this.c(tx).feeStructure.findFirst({
      where: { id, deletedAt: null },
      include: structureInclude,
    });
  }

  activeStructures(academicYearId: string, tx?: Client) {
    return this.c(tx).feeStructure.findMany({
      where: { academicYearId, active: true, deletedAt: null },
      include: structureInclude,
      orderBy: { createdAt: 'asc' },
    });
  }

  createStructure(tx: Client, data: Prisma.FeeStructureUncheckedCreateInput) {
    return tx.feeStructure.create({ data });
  }

  updateStructure(tx: Client, id: string, data: Prisma.FeeStructureUncheckedUpdateInput) {
    return tx.feeStructure.update({ where: { id }, data });
  }

  async replaceStructureParts(
    tx: Client,
    structureId: string,
    items: Prisma.FeeItemCreateManyInput[],
    plans: Prisma.FeeInstallmentPlanCreateManyInput[],
  ) {
    await tx.feeItem.deleteMany({ where: { structureId } });
    await tx.feeInstallmentPlan.deleteMany({ where: { structureId } });
    await tx.feeItem.createMany({ data: items });
    await tx.feeInstallmentPlan.createMany({ data: plans });
  }

  academicYear(id: string, tx?: Client) {
    return this.c(tx).academicYear.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true },
    });
  }

  level(id: string) {
    return this.prisma.db.level.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, programId: true },
    });
  }

  program(id: string) {
    return this.prisma.db.program.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
  }

  // ─── Tiers payeurs ───

  thirdParties() {
    return this.prisma.db.thirdPartyPayer.findMany({ orderBy: { name: 'asc' } });
  }

  findThirdParty(id: string, tx?: Client) {
    return this.c(tx).thirdPartyPayer.findFirst({ where: { id } });
  }

  createThirdParty(tx: Client, data: Prisma.ThirdPartyPayerUncheckedCreateInput) {
    return tx.thirdPartyPayer.create({ data });
  }

  updateThirdParty(tx: Client, id: string, data: Prisma.ThirdPartyPayerUncheckedUpdateInput) {
    return tx.thirdPartyPayer.update({ where: { id }, data });
  }

  // ─── Inscriptions et étudiants (lecture pour la facturation) ───

  enrollment(id: string, tx?: Client) {
    return this.c(tx).studentEnrollment.findFirst({
      where: { id },
      select: {
        id: true,
        studentId: true,
        academicYearId: true,
        programId: true,
        levelId: true,
        type: true,
        status: true,
        student: { select: { id: true, category: true, firstName: true, lastName: true } },
      },
    });
  }

  student(id: string, tx?: Client) {
    return this.c(tx).student.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, matricule: true, category: true },
    });
  }

  // ─── Factures ───

  invoices(where: Prisma.InvoiceWhereInput, skip: number, take: number, orderBy: object[]) {
    return Promise.all([
      this.prisma.db.invoice.findMany({
        where,
        include: invoiceInclude,
        skip,
        take,
        orderBy: orderBy as Prisma.InvoiceOrderByWithRelationInput[],
      }),
      this.prisma.db.invoice.count({ where }),
    ]);
  }

  studentInvoices(studentId: string, statuses: Prisma.InvoiceWhereInput['status']) {
    return this.prisma.db.invoice.findMany({
      where: { studentId, status: statuses },
      include: invoiceInclude,
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  /** Factures en retard : une échéance passée dont la part restante (après avoirs, imputés en fin) dépasse le payé. */
  overdueIds(today: string): Promise<string[]> {
    return this.prisma
      .tx((tx) =>
        tx.$queryRaw<{ id: string }[]>(Prisma.sql`
          SELECT i.id FROM invoices i
           WHERE i.kind = 'invoice' AND i.status IN ('issued', 'partially_paid')
             AND (SELECT coalesce(sum(n.amount), 0) FROM invoice_installments n
                   WHERE n.invoice_id = i.id AND n.due_date < ${today}::date)
               - greatest(0, i.credited_amount - (SELECT coalesce(sum(n.amount), 0) FROM invoice_installments n
                   WHERE n.invoice_id = i.id AND n.due_date >= ${today}::date))
               > i.paid_amount`),
      )
      .then((rows) => rows.map((r) => r.id));
  }

  findInvoice(id: string, tx?: Client) {
    return this.c(tx).invoice.findFirst({ where: { id }, include: invoiceDetailInclude });
  }

  /** Verrou de ligne : sérialise les opérations concurrentes sur une même facture (avoirs, remises, paiements). */
  async lockInvoice(tx: Client, id: string): Promise<void> {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM invoices WHERE id = ${id}::uuid FOR UPDATE`);
  }

  liveEnrollmentInvoice(enrollmentId: string, tx?: Client) {
    return this.c(tx).invoice.findFirst({
      where: { enrollmentId, source: 'enrollment', kind: 'invoice', status: { not: 'cancelled' } },
      select: { id: true, number: true },
    });
  }

  createInvoice(tx: Client, data: Prisma.InvoiceUncheckedCreateInput) {
    return tx.invoice.create({ data });
  }

  updateInvoice(tx: Client, id: string, data: Prisma.InvoiceUncheckedUpdateInput) {
    return tx.invoice.update({ where: { id }, data });
  }

  async replaceInvoiceParts(
    tx: Client,
    invoiceId: string,
    lines: Prisma.InvoiceLineCreateManyInput[] | null,
    installments: Prisma.InvoiceInstallmentCreateManyInput[],
  ) {
    if (lines) {
      await tx.invoiceLine.deleteMany({ where: { invoiceId } });
      await tx.invoiceLine.createMany({ data: lines });
    }
    await tx.invoiceInstallment.deleteMany({ where: { invoiceId } });
    await tx.invoiceInstallment.createMany({ data: installments });
  }

  addInvoiceLine(tx: Client, data: Prisma.InvoiceLineUncheckedCreateInput) {
    return tx.invoiceLine.create({ data });
  }

  // ─── Remises ───

  discounts(where: Prisma.DiscountWhereInput, skip: number, take: number, orderBy: object[]) {
    return Promise.all([
      this.prisma.db.discount.findMany({
        where,
        include: discountInclude,
        skip,
        take,
        orderBy: orderBy as Prisma.DiscountOrderByWithRelationInput[],
      }),
      this.prisma.db.discount.count({ where }),
    ]);
  }

  studentDiscounts(studentId: string) {
    return this.prisma.db.discount.findMany({
      where: { studentId },
      include: discountInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  findDiscount(id: string, tx?: Client) {
    return this.c(tx).discount.findFirst({ where: { id }, include: discountInclude });
  }

  /** Remises en attente sur une facture (leur total réserve le reste dû). */
  pendingDiscountTotal(invoiceId: string, tx?: Client) {
    return this.c(tx)
      .discount.aggregate({ where: { invoiceId, status: 'pending' }, _sum: { amount: true } })
      .then((r) => r._sum.amount ?? 0n);
  }

  createDiscount(tx: Client, data: Prisma.DiscountUncheckedCreateInput) {
    return tx.discount.create({ data });
  }

  updateDiscount(tx: Client, id: string, data: Prisma.DiscountUncheckedUpdateInput) {
    return tx.discount.update({ where: { id }, data });
  }
}
