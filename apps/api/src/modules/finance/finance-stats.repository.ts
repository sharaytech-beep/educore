import { Injectable } from '@nestjs/common';
import { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';
import { enrollmentFilters, type IndicatorScope } from '../../core/workspace/indicators';

export type CashGroup = 'month' | 'method' | 'total';

/** La sélection porte-t-elle sur la structure (formation, niveau, campus) ? */
export function structural(scope: IndicatorScope): boolean {
  return Boolean(scope.programId || scope.levelId || scope.campusId);
}

/**
 * Agrégats financiers pour le reporting (module 18), en SQL et en entiers FCFA.
 * - Facturé, réglé, restant dû et retards portent sur les factures émises de l'année retenue.
 * - L'encaissé porte sur la période (filtre, sinon dates de l'année) : paiements valides moins remboursements
 *   versés ; avec un filtre de formation, de niveau ou de campus, ce sont les sommes affectées aux factures de la
 *   sélection (un paiement n'appartient à aucune formation tant qu'il n'est pas affecté, D-82).
 */
@Injectable()
export class FinanceStatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private query<T>(sql: Prisma.Sql): Promise<T[]> {
    return this.prisma.tx((tx) => tx.$queryRaw<T[]>(sql));
  }

  /**
   * Factures émises de l'année (alias i), rattachées à l'inscription facturée ou, à défaut, à l'inscription
   * principale de l'étudiant sur l'année (alias e, classe c, formation pr).
   */
  private invoices(scope: IndicatorScope, opts: { labels?: boolean } = {}): Prisma.Sql {
    const needEnrollment = structural(scope) || opts.labels;
    const enrollment = needEnrollment
      ? Prisma.sql`
      LEFT JOIN LATERAL (
        SELECT x.id, x.program_id, x.level_id, x.campus_id, x.class_id
          FROM student_enrollments x
         WHERE x.id = i.enrollment_id
            OR (i.enrollment_id IS NULL AND x.student_id = i.student_id
                AND x.academic_year_id = i.academic_year_id AND x.status <> 'cancelled')
         ORDER BY (x.id = i.enrollment_id) DESC, x.is_secondary, x.created_at DESC
         LIMIT 1
      ) e ON true
      LEFT JOIN classes c ON c.id = e.class_id
      ${opts.labels ? Prisma.sql`LEFT JOIN programs pr ON pr.id = e.program_id` : Prisma.empty}`
      : Prisma.empty;
    return Prisma.sql`
      FROM invoices i
      ${enrollment}
     WHERE i.institution_id = ${scope.institutionId}::uuid
       AND i.kind = 'invoice'
       AND i.status <> 'draft'
       AND i.academic_year_id = ${scope.year!.id}::uuid
       ${needEnrollment ? enrollmentFilters(scope) : Prisma.empty}`;
  }

  /** Facturé, avoirs, réglé, nombre de factures. */
  async invoiced(scope: IndicatorScope) {
    const [row] = await this.query<{
      invoiced: bigint | null;
      credited: bigint | null;
      paid: bigint | null;
      count: bigint;
    }>(Prisma.sql`
      SELECT sum(i.total)::bigint AS invoiced, sum(i.credited_amount)::bigint AS credited,
             sum(i.paid_amount)::bigint AS paid, count(*) AS count
      ${this.invoices(scope)}`);
    const invoiced = BigInt(row?.invoiced ?? 0n);
    const credited = BigInt(row?.credited ?? 0n);
    const paid = BigInt(row?.paid ?? 0n);
    return {
      invoiced,
      credited,
      paid,
      outstanding: invoiced - credited - paid,
      count: Number(row?.count ?? 0),
    };
  }

  /**
   * Montant en retard : pour chaque facture ouverte, les avoirs sont imputés sur les dernières échéances et les
   * paiements sur les premières (même règle que `scheduleState`), puis on somme le reste des échéances passées.
   */
  async overdue(scope: IndicatorScope): Promise<bigint> {
    const [row] = await this.query<{ overdue: bigint | null }>(Prisma.sql`
      WITH inv AS (
        SELECT i.id, i.paid_amount, i.credited_amount
        ${this.invoices(scope)}
          AND i.status IN ('issued', 'partially_paid')
      ), inst AS (
        SELECT n.invoice_id, n.rank, n.amount, n.due_date, inv.paid_amount, inv.credited_amount,
               COALESCE(sum(n.amount) OVER (PARTITION BY n.invoice_id ORDER BY n.rank
                          ROWS BETWEEN 1 FOLLOWING AND UNBOUNDED FOLLOWING), 0) AS after
          FROM invoice_installments n
          JOIN inv ON inv.id = n.invoice_id
      ), eff AS (
        SELECT *, amount - LEAST(amount, GREATEST(credited_amount - after, 0)) AS effective
          FROM inst
      ), cum AS (
        SELECT *, COALESCE(sum(effective) OVER (PARTITION BY invoice_id ORDER BY rank
                             ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS before
          FROM eff
      )
      SELECT sum(effective - LEAST(effective, GREATEST(paid_amount - before, 0)))
               FILTER (WHERE due_date < ${scope.today}::date)::bigint AS overdue
        FROM cum`);
    return BigInt(row?.overdue ?? 0n);
  }

  /** Encaissements de la période, au total, par mois ou par mode de paiement. */
  async cash(scope: IndicatorScope, from: string, to: string, group: CashGroup) {
    const key = {
      month: Prisma.sql`to_char(date_trunc('month', p.paid_on), 'YYYY-MM')`,
      method: Prisma.sql`m.label`,
      total: Prisma.sql`'total'`,
    }[group];
    const join =
      group === 'method' ? Prisma.sql`JOIN payment_methods m ON m.id = p.method_id` : Prisma.empty;
    const range = Prisma.sql`p.paid_on BETWEEN ${from}::date AND ${to}::date`;
    let rows: { key: string; amount: bigint | null; count: bigint }[];
    if (structural(scope)) {
      // Sommes affectées aux factures de la sélection (année et structure).
      rows = await this.query(Prisma.sql`
        WITH sel AS (SELECT i.id ${this.invoices(scope)})
        SELECT ${key} AS key, sum(a.amount)::bigint AS amount, count(DISTINCT p.id) AS count
          FROM payment_allocations a
          JOIN sel ON sel.id = a.invoice_id
          JOIN payments p ON p.id = a.payment_id
          ${join}
         WHERE p.status = 'valid' AND ${range}
         GROUP BY 1 ORDER BY 1`);
    } else {
      rows = await this.query(Prisma.sql`
        SELECT ${key} AS key, sum(p.amount)::bigint AS amount, count(*) AS count
          FROM payments p
          ${join}
         WHERE p.institution_id = ${scope.institutionId}::uuid
           AND p.status = 'valid' AND ${range}
         GROUP BY 1 ORDER BY 1`);
    }
    return rows.map((r) => ({
      key: r.key,
      amount: BigInt(r.amount ?? 0n),
      count: Number(r.count),
    }));
  }

  /** Remboursements versés sur la période (déduits de l'encaissé sans filtre de structure). */
  async refunded(scope: IndicatorScope, from: string, to: string): Promise<bigint> {
    const [row] = await this.query<{ amount: bigint | null }>(Prisma.sql`
      SELECT sum(f.amount)::bigint AS amount
        FROM refunds f
       WHERE f.institution_id = ${scope.institutionId}::uuid
         AND f.status = 'paid'
         AND (f.paid_at AT TIME ZONE 'Africa/Dakar')::date BETWEEN ${from}::date AND ${to}::date`);
    return BigInt(row?.amount ?? 0n);
  }

  /** Facturé par type de frais (lignes de frais des factures non annulées, avant remises). */
  async byFeeType(scope: IndicatorScope) {
    const rows = await this.query<{ key: string; label: string; amount: bigint }>(Prisma.sql`
      WITH sel AS (SELECT i.id ${this.invoices(scope)} AND i.status <> 'cancelled')
      SELECT COALESCE(ft.id::text, l.label) AS key, COALESCE(ft.name, l.label) AS label,
             sum(l.amount)::bigint AS amount
        FROM invoice_lines l
        JOIN sel ON sel.id = l.invoice_id
        LEFT JOIN fee_types ft ON ft.id = l.fee_type_id
       WHERE l.kind = 'fee'
       GROUP BY 1, 2
       ORDER BY 3 DESC`);
    return rows.map((r) => ({ key: r.key, label: r.label, amount: BigInt(r.amount) }));
  }

  /** Facturé (net des avoirs), réglé et restant dû par formation. */
  async byProgram(scope: IndicatorScope) {
    const rows = await this.query<{
      program: string;
      invoiced: bigint;
      paid: bigint;
      outstanding: bigint;
    }>(Prisma.sql`
      SELECT COALESCE(pr.name, 'Sans formation') AS program,
             sum(i.total - i.credited_amount)::bigint AS invoiced,
             sum(i.paid_amount)::bigint AS paid,
             sum(i.total - i.credited_amount - i.paid_amount)::bigint AS outstanding
      ${this.invoices(scope, { labels: true })}
      GROUP BY pr.name
      ORDER BY 2 DESC`);
    return rows.map((r) => ({
      program: r.program,
      invoiced: BigInt(r.invoiced),
      paid: BigInt(r.paid),
      outstanding: BigInt(r.outstanding),
    }));
  }

  /** Derniers paiements valides. */
  latestPayments(take: number) {
    return this.prisma.db.payment.findMany({
      where: { status: 'valid' },
      orderBy: [{ paidOn: 'desc' }, { createdAt: 'desc' }],
      take,
      select: {
        id: true,
        reference: true,
        amount: true,
        paidOn: true,
        method: { select: { label: true } },
        student: { select: { firstName: true, lastName: true } },
      },
    });
  }
}
