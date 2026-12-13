import { Injectable } from '@nestjs/common';
import { Prisma, type TenantTransactionClient } from '@educore/database';
import { DECLARABLE_METHOD_KINDS } from '@educore/validation';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient;

export const declarationInclude = {
  student: { select: { id: true, firstName: true, lastName: true, matricule: true } },
  invoice: {
    select: { id: true, number: true, total: true, paidAmount: true, creditedAmount: true },
  },
  method: { select: { id: true, label: true, kind: true } },
  proofFile: { select: { mimeType: true } },
  payment: { select: { id: true, reference: true } },
} satisfies Prisma.PaymentDeclarationInclude;
export type DeclarationRow = Prisma.PaymentDeclarationGetPayload<{
  include: typeof declarationInclude;
}>;

/** Accès Prisma des paiements Mobile Money déclarés (D-91). */
@Injectable()
export class PaymentDeclarationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: Client) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  private c(tx?: Client) {
    return tx ?? this.prisma.db;
  }

  declarableMethods() {
    return this.prisma.db.paymentMethod.findMany({
      where: { active: true, kind: { in: [...DECLARABLE_METHOD_KINDS] } },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
      select: { id: true, kind: true, label: true, instructions: true },
    });
  }

  findMethod(id: string) {
    return this.prisma.db.paymentMethod.findFirst({ where: { id } });
  }

  findInvoice(id: string) {
    return this.prisma.db.invoice.findFirst({
      where: { id },
      select: {
        id: true,
        kind: true,
        status: true,
        studentId: true,
        total: true,
        paidAmount: true,
        creditedAmount: true,
      },
    });
  }

  /** Verrouille la facture et la relit (reste dû à jour). */
  async lockInvoice(tx: Client, id: string) {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM invoices WHERE id = ${id}::uuid FOR UPDATE`);
    return tx.invoice.findFirstOrThrow({
      where: { id },
      select: { total: true, paidAmount: true, creditedAmount: true },
    });
  }

  /** Montant déjà déclaré et en attente de vérification sur une facture. */
  async pendingAmount(invoiceId: string, tx?: Client): Promise<bigint> {
    const agg = await this.c(tx).paymentDeclaration.aggregate({
      where: { invoiceId, status: 'pending' },
      _sum: { amount: true },
    });
    return agg._sum.amount ?? 0n;
  }

  /** Paiement valide déjà enregistré avec cette référence de transaction pour ce mode. */
  paymentWithReference(methodId: string, reference: string, tx?: Client) {
    return this.c(tx).payment.findFirst({
      where: {
        methodId,
        status: 'valid',
        externalReference: { equals: reference.trim(), mode: 'insensitive' },
      },
      select: { reference: true },
    });
  }

  create(tx: Client, data: Prisma.PaymentDeclarationUncheckedCreateInput) {
    return tx.paymentDeclaration.create({ data });
  }

  update(tx: Client, id: string, data: Prisma.PaymentDeclarationUncheckedUpdateInput) {
    return tx.paymentDeclaration.update({ where: { id }, data });
  }

  /** Verrou de ligne : une déclaration n'est traitée qu'une fois, même par deux personnes en même temps. */
  async lock(tx: Client, id: string): Promise<void> {
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM payment_declarations WHERE id = ${id}::uuid FOR UPDATE`,
    );
  }

  find(id: string, tx?: Client) {
    return this.c(tx).paymentDeclaration.findFirst({ where: { id }, include: declarationInclude });
  }

  list(where: Prisma.PaymentDeclarationWhereInput, skip: number, take: number) {
    return Promise.all([
      this.prisma.db.paymentDeclaration.findMany({
        where,
        include: declarationInclude,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.db.paymentDeclaration.count({ where }),
    ]);
  }

  countPending() {
    return this.prisma.db.paymentDeclaration.count({ where: { status: 'pending' } });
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
}
