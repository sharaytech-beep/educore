import { Injectable } from '@nestjs/common';
import { Prisma, type TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient;

const studentSelect = { select: { id: true, firstName: true, lastName: true, matricule: true } };

export const paymentInclude = {
  student: studentSelect,
  method: { select: { id: true, label: true, kind: true } },
} satisfies Prisma.PaymentInclude;
export type PaymentRow = Prisma.PaymentGetPayload<{ include: typeof paymentInclude }>;

export const refundInclude = {
  student: studentSelect,
  payment: { select: { reference: true } },
  method: { select: { label: true } },
} satisfies Prisma.RefundInclude;
export type RefundRow = Prisma.RefundGetPayload<{ include: typeof refundInclude }>;

export const paymentDetailInclude = {
  ...paymentInclude,
  allocations: {
    orderBy: { createdAt: 'asc' as const },
    include: { invoice: { select: { number: true } } },
  },
  refunds: { orderBy: { createdAt: 'asc' as const }, include: refundInclude },
  cashSession: { select: { id: true, register: { select: { name: true } } } },
} satisfies Prisma.PaymentInclude;
export type PaymentDetailRow = Prisma.PaymentGetPayload<{ include: typeof paymentDetailInclude }>;

export const sessionInclude = {
  register: { select: { name: true } },
  transactions: { orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.CashSessionInclude;
export type SessionRow = Prisma.CashSessionGetPayload<{ include: typeof sessionInclude }>;

export const openInvoiceInclude = {
  installments: { orderBy: { rank: 'asc' as const } },
} satisfies Prisma.InvoiceInclude;

export const reminderInclude = {
  student: studentSelect,
  invoice: { select: { number: true } },
} satisfies Prisma.PaymentReminderInclude;
export type ReminderRow = Prisma.PaymentReminderGetPayload<{ include: typeof reminderInclude }>;

/** Accès Prisma du module 15 (paiements, caisse, remboursements, relances, paiement en ligne). */
@Injectable()
export class PaymentsRepository {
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

  // ─── Modes de paiement ───

  methods(tx?: Client) {
    return this.c(tx).paymentMethod.findMany({
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    });
  }

  createMethods(tx: Client, rows: Prisma.PaymentMethodCreateManyInput[]) {
    return tx.paymentMethod.createMany({ data: rows, skipDuplicates: true });
  }

  findMethod(id: string, tx?: Client) {
    return this.c(tx).paymentMethod.findFirst({ where: { id } });
  }

  methodOfKind(kind: Prisma.PaymentMethodWhereInput['kind'], tx?: Client) {
    return this.c(tx).paymentMethod.findFirst({
      where: { kind, active: true },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    });
  }

  createMethod(tx: Client, data: Prisma.PaymentMethodUncheckedCreateInput) {
    return tx.paymentMethod.create({ data });
  }

  updateMethod(tx: Client, id: string, data: Prisma.PaymentMethodUncheckedUpdateInput) {
    return tx.paymentMethod.update({ where: { id }, data });
  }

  // ─── Paiements ───

  payments(where: Prisma.PaymentWhereInput, skip: number, take: number, orderBy: object[]) {
    return Promise.all([
      this.prisma.db.payment.findMany({
        where,
        include: paymentInclude,
        skip,
        take,
        orderBy: orderBy as Prisma.PaymentOrderByWithRelationInput[],
      }),
      this.prisma.db.payment.count({ where }),
    ]);
  }

  /** Paiements valides d'un étudiant (trop-perçu, fiche). */
  studentPayments(studentId: string, tx?: Client) {
    return this.c(tx).payment.findMany({
      where: { studentId },
      include: paymentInclude,
      orderBy: [{ paidOn: 'desc' }, { createdAt: 'desc' }],
    });
  }

  findPayment(id: string, tx?: Client) {
    return this.c(tx).payment.findFirst({ where: { id }, include: paymentDetailInclude });
  }

  /** Verrou de ligne : sérialise les opérations sur un même paiement (affectation, remboursement, annulation). */
  async lockPayment(tx: Client, id: string): Promise<void> {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM payments WHERE id = ${id}::uuid FOR UPDATE`);
  }

  async lockInvoices(tx: Client, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const sorted = [...new Set(ids)].sort();
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM invoices WHERE id IN (${Prisma.join(
        sorted.map((id) => Prisma.sql`${id}::uuid`),
      )}) ORDER BY id FOR UPDATE`,
    );
  }

  createPayment(tx: Client, data: Prisma.PaymentUncheckedCreateInput) {
    return tx.payment.create({ data });
  }

  updatePayment(tx: Client, id: string, data: Prisma.PaymentUncheckedUpdateInput) {
    return tx.payment.update({ where: { id }, data });
  }

  createAllocation(tx: Client, data: Prisma.PaymentAllocationUncheckedCreateInput) {
    return tx.paymentAllocation.create({ data });
  }

  /** Part nette de chaque paiement valide sur une facture. */
  async invoiceShares(tx: Client, invoiceId: string) {
    const rows = await tx.$queryRaw<{ payment_id: string; net: bigint; created_at: Date }[]>(
      Prisma.sql`SELECT a.payment_id, sum(a.amount)::bigint AS net, p.created_at
                   FROM payment_allocations a JOIN payments p ON p.id = a.payment_id
                  WHERE a.invoice_id = ${invoiceId}::uuid AND p.status = 'valid'
                  GROUP BY a.payment_id, p.created_at`,
    );
    return rows.map((r) => ({
      paymentId: r.payment_id,
      net: BigInt(r.net),
      createdAt: r.created_at.toISOString(),
    }));
  }

  /** Part nette d'un paiement sur chaque facture. */
  async paymentNets(tx: Client | undefined, paymentId: string) {
    const rows = await this.c(tx).paymentAllocation.groupBy({
      by: ['invoiceId'],
      where: { paymentId },
      _sum: { amount: true },
    });
    return rows
      .map((r) => ({ invoiceId: r.invoiceId, net: r._sum.amount ?? 0n }))
      .filter((r) => r.net > 0n);
  }

  /** Paiements nets par facture (écran de la facture). */
  async invoicePayments(invoiceId: string) {
    const rows = await this.prisma.db.paymentAllocation.groupBy({
      by: ['paymentId'],
      where: { invoiceId, payment: { status: 'valid' } },
      _sum: { amount: true },
    });
    const nets = rows.filter((r) => (r._sum.amount ?? 0n) > 0n);
    if (nets.length === 0) return [];
    const payments = await this.prisma.db.payment.findMany({
      where: { id: { in: nets.map((r) => r.paymentId) } },
      include: paymentInclude,
      orderBy: [{ paidOn: 'asc' }, { createdAt: 'asc' }],
    });
    const byId = new Map(nets.map((r) => [r.paymentId, r._sum.amount ?? 0n]));
    return payments.map((p) => ({ payment: p, amount: byId.get(p.id) ?? 0n }));
  }

  /** Factures de l'étudiant ouvertes au paiement (hors factures adressées à un tiers payeur, sauf demande). */
  openInvoices(tx: Client, studentId: string, ids?: string[]) {
    return tx.invoice.findMany({
      where: {
        studentId,
        kind: 'invoice',
        status: { in: ['issued', 'partially_paid'] },
        ...(ids ? { id: { in: ids } } : { thirdPartyId: null }),
      },
      include: openInvoiceInclude,
    });
  }

  findInvoiceById(id: string) {
    return this.prisma.db.invoice.findFirst({
      where: { id },
      select: { id: true, kind: true, status: true, studentId: true },
    });
  }

  findIssuedInvoice(tx: Client, id: string) {
    return tx.invoice.findFirst({ where: { id }, include: openInvoiceInclude });
  }

  updateInvoice(tx: Client, id: string, data: Prisma.InvoiceUncheckedUpdateInput) {
    return tx.invoice.update({ where: { id }, data });
  }

  // ─── Remboursements ───

  refunds(where: Prisma.RefundWhereInput, skip: number, take: number, orderBy: object[]) {
    return Promise.all([
      this.prisma.db.refund.findMany({
        where,
        include: refundInclude,
        skip,
        take,
        orderBy: orderBy as Prisma.RefundOrderByWithRelationInput[],
      }),
      this.prisma.db.refund.count({ where }),
    ]);
  }

  findRefund(id: string, tx?: Client) {
    return this.c(tx).refund.findFirst({ where: { id }, include: refundInclude });
  }

  async lockRefund(tx: Client, id: string): Promise<void> {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM refunds WHERE id = ${id}::uuid FOR UPDATE`);
  }

  createRefund(tx: Client, data: Prisma.RefundUncheckedCreateInput) {
    return tx.refund.create({ data });
  }

  updateRefund(tx: Client, id: string, data: Prisma.RefundUncheckedUpdateInput) {
    return tx.refund.update({ where: { id }, data });
  }

  // ─── Caisse ───

  registers() {
    return this.prisma.db.cashRegister.findMany({
      orderBy: [{ archivedAt: { sort: 'asc', nulls: 'first' } }, { name: 'asc' }],
      include: {
        campus: { select: { name: true } },
        sessions: {
          where: { status: 'open' },
          select: { id: true, openedById: true, openedAt: true },
        },
      },
    });
  }

  findRegister(id: string, tx?: Client) {
    return this.c(tx).cashRegister.findFirst({ where: { id } });
  }

  campus(id: string) {
    return this.prisma.db.campus.findFirst({ where: { id }, select: { id: true } });
  }

  createRegister(tx: Client, data: Prisma.CashRegisterUncheckedCreateInput) {
    return tx.cashRegister.create({ data });
  }

  updateRegister(tx: Client, id: string, data: Prisma.CashRegisterUncheckedUpdateInput) {
    return tx.cashRegister.update({ where: { id }, data });
  }

  sessions(where: Prisma.CashSessionWhereInput, skip: number, take: number) {
    return Promise.all([
      this.prisma.db.cashSession.findMany({
        where,
        include: sessionInclude,
        skip,
        take,
        orderBy: [{ openedAt: 'desc' }],
      }),
      this.prisma.db.cashSession.count({ where }),
    ]);
  }

  findSession(id: string, tx?: Client) {
    return this.c(tx).cashSession.findFirst({ where: { id }, include: sessionInclude });
  }

  openSessionOf(userId: string, tx?: Client) {
    return this.c(tx).cashSession.findFirst({
      where: { openedById: userId, status: 'open' },
      include: sessionInclude,
    });
  }

  async lockSession(tx: Client, id: string): Promise<void> {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM cash_sessions WHERE id = ${id}::uuid FOR UPDATE`);
  }

  createSession(tx: Client, data: Prisma.CashSessionUncheckedCreateInput) {
    return tx.cashSession.create({ data });
  }

  updateSession(tx: Client, id: string, data: Prisma.CashSessionUncheckedUpdateInput) {
    return tx.cashSession.update({ where: { id }, data });
  }

  sessionMovements(tx: Client, sessionId: string) {
    return tx.cashTransaction.findMany({ where: { sessionId }, select: { amount: true } });
  }

  createCashTransaction(tx: Client, data: Prisma.CashTransactionUncheckedCreateInput) {
    return tx.cashTransaction.create({ data });
  }

  // ─── Paiement en ligne ───

  /** Établissement d'un paiement en ligne (notification d'un opérateur, hors établissement : SECURITY DEFINER). */
  async intentInstitution(intentId: string): Promise<string | null> {
    const rows = await this.prisma.db.$queryRaw<{ id: string | null }[]>(
      Prisma.sql`SELECT educore_payment_intent_institution(${intentId}::uuid) AS id`,
    );
    return rows[0]?.id ?? null;
  }

  findIntent(id: string, tx?: Client) {
    return this.c(tx).paymentIntent.findFirst({
      where: { id },
      include: {
        invoice: { select: { number: true } },
        payment: { select: { id: true, reference: true } },
      },
    });
  }

  async lockIntent(tx: Client, id: string): Promise<void> {
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM payment_intents WHERE id = ${id}::uuid FOR UPDATE`,
    );
  }

  createIntent(tx: Client, data: Prisma.PaymentIntentUncheckedCreateInput) {
    return tx.paymentIntent.create({ data });
  }

  updateIntent(tx: Client | undefined, id: string, data: Prisma.PaymentIntentUncheckedUpdateInput) {
    return this.c(tx).paymentIntent.update({ where: { id }, data });
  }

  /** Journalise une notification ; false si elle a déjà été reçue (rejeu). */
  async recordProviderEvent(
    tx: Client,
    data: Prisma.PaymentProviderEventUncheckedCreateInput,
  ): Promise<boolean> {
    const rows = await tx.paymentProviderEvent.createMany({ data: [data], skipDuplicates: true });
    return rows.count === 1;
  }

  // ─── Impayés, relances ───

  /** Factures ouvertes avec leurs échéances (impayés, retards). */
  openInvoicesWithStudents(where: Prisma.InvoiceWhereInput = {}) {
    return this.prisma.db.invoice.findMany({
      where: { kind: 'invoice', status: { in: ['issued', 'partially_paid'] }, ...where },
      include: {
        installments: { orderBy: { rank: 'asc' } },
        student: {
          select: {
            ...studentSelect.select,
            enrollments: {
              orderBy: { createdAt: 'desc' as const },
              take: 1,
              select: { program: { select: { id: true, name: true } } },
            },
          },
        },
        enrollment: { select: { program: { select: { id: true, name: true } } } },
      },
    });
  }

  reminderStats(studentIds: string[]) {
    if (studentIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.paymentReminder.groupBy({
      by: ['studentId'],
      where: { studentId: { in: studentIds } },
      _count: { _all: true },
      _max: { sentAt: true },
    });
  }

  reminders(where: Prisma.PaymentReminderWhereInput, skip: number, take: number) {
    return Promise.all([
      this.prisma.db.paymentReminder.findMany({
        where,
        include: reminderInclude,
        skip,
        take,
        orderBy: { sentAt: 'desc' },
      }),
      this.prisma.db.paymentReminder.count({ where }),
    ]);
  }

  sentStages(installmentIds: string[]) {
    if (installmentIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.paymentReminder.findMany({
      where: { installmentId: { in: installmentIds }, kind: 'automatic' },
      select: { installmentId: true, stage: true },
    });
  }

  /** Inscrit une relance ; null si ce palier de cette échéance est déjà relancé (autre instance de l'API). */
  async createReminder(data: Prisma.PaymentReminderUncheckedCreateInput) {
    try {
      return await this.prisma.db.paymentReminder.create({ data });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        return null;
      throw error;
    }
  }

  noticedInstallments(installmentIds: string[]) {
    if (installmentIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.overdueNotice.findMany({
      where: { installmentId: { in: installmentIds } },
      select: { installmentId: true },
    });
  }

  /** Constate une échéance en retard ; false si elle l'est déjà. */
  async createNotice(tx: Client, data: Prisma.OverdueNoticeUncheckedCreateInput): Promise<boolean> {
    const rows = await tx.overdueNotice.createMany({ data: [data], skipDuplicates: true });
    return rows.count === 1;
  }

  /** Établissements ayant une échéance passée sur une facture ouverte (tâche quotidienne : SECURITY DEFINER). */
  async institutionsWithDue(today: string): Promise<string[]> {
    const rows = await this.prisma.db.$queryRaw<{ institution_id: string }[]>(
      Prisma.sql`SELECT institution_id FROM educore_finance_institutions_with_due(${today}::date)`,
    );
    return rows.map((r) => r.institution_id);
  }

  /** Destinataires d'une relance : compte de l'étudiant et tuteurs autorisés à voir les finances. */
  recipients(studentIds: string[]) {
    return this.prisma.db.student.findMany({
      where: { id: { in: studentIds } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        matricule: true,
        email: true,
        userId: true,
        guardians: {
          where: { canViewFinance: true },
          select: { guardian: { select: { userId: true, email: true } } },
        },
      },
    });
  }

  institution(id: string) {
    return this.prisma.db.institution.findFirst({
      where: { id },
      select: { name: true, officialName: true, timezone: true },
    });
  }

  // ─── Tableaux financiers ───

  reportInvoices(where: Prisma.InvoiceWhereInput) {
    return this.prisma.db.invoice.findMany({
      where: { kind: 'invoice', status: { not: 'draft' }, ...where },
      select: {
        id: true,
        status: true,
        total: true,
        paidAmount: true,
        creditedAmount: true,
        installments: { select: { amount: true, dueDate: true }, orderBy: { rank: 'asc' } },
        enrollment: { select: { program: { select: { id: true, name: true } } } },
        structure: { select: { program: { select: { id: true, name: true } } } },
        // Facture sans inscription liée : formation de la dernière inscription de l'étudiant.
        student: {
          select: {
            enrollments: {
              orderBy: { createdAt: 'desc' as const },
              take: 1,
              select: { program: { select: { id: true, name: true } } },
            },
          },
        },
      },
    });
  }

  async revenueSeries(from: string, to: string, unit: 'day' | 'month' | 'year') {
    const rows = await this.prisma.tx((tx) =>
      tx.$queryRaw<{ period: Date; amount: bigint; count: bigint }[]>(Prisma.sql`
        SELECT date_trunc(${unit}, p.paid_on)::date AS period, sum(p.amount)::bigint AS amount,
               count(*)::bigint AS count
          FROM payments p
         WHERE p.status = 'valid' AND p.paid_on BETWEEN ${from}::date AND ${to}::date
         GROUP BY 1 ORDER BY 1`),
    );
    return rows.map((r) => ({
      period: r.period,
      amount: BigInt(r.amount),
      count: Number(r.count),
    }));
  }

  async revenueByMethod(from: string, to: string) {
    const rows = await this.prisma.tx((tx) =>
      tx.$queryRaw<{ label: string; amount: bigint; count: bigint }[]>(Prisma.sql`
        SELECT m.label, sum(p.amount)::bigint AS amount, count(*)::bigint AS count
          FROM payments p JOIN payment_methods m ON m.id = p.method_id
         WHERE p.status = 'valid' AND p.paid_on BETWEEN ${from}::date AND ${to}::date
         GROUP BY m.label ORDER BY 2 DESC`),
    );
    return rows.map((r) => ({ label: r.label, amount: BigInt(r.amount), count: Number(r.count) }));
  }

  async refundedBetween(from: string, to: string): Promise<bigint> {
    const r = await this.prisma.db.refund.aggregate({
      where: {
        status: 'paid',
        paidAt: { gte: new Date(`${from}T00:00:00Z`), lt: new Date(`${to}T23:59:59.999Z`) },
      },
      _sum: { amount: true },
    });
    return r._sum.amount ?? 0n;
  }
}
