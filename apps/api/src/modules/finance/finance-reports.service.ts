import { HttpStatus, Injectable } from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import type { DashboardKpi, FinanceReportDto, FinanceReportQuery } from '@educore/validation';
import type { Prisma } from '@educore/database';
import { fromIsoDate } from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import type { GeneratedDocument } from '../documents/document-generator';
import { DocumentsService } from '../documents/documents.service';
import { isoDate, todayIso } from './finance.mapper';
import { scheduleState } from './finance.rules';
import { PaymentsRepository } from './payments.repository';
import { recoveryRate } from './payments.rules';

/**
 * Tableaux financiers (module 15, PRD §9.8) : recettes par jour, mois ou année, facturé, encaissé, restant dû,
 * retards, taux de recouvrement, répartition par mode de paiement et par formation. Tout est lu en base.
 */
@Injectable()
export class FinanceReportsService {
  constructor(
    private readonly repository: PaymentsRepository,
    private readonly documents: DocumentsService,
  ) {}

  async summary(query: FinanceReportQuery): Promise<FinanceReportDto> {
    const today = todayIso();
    const to = query.to ?? today;
    const from = query.from ?? `${to.slice(0, 4)}-01-01`;
    if (from > to) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'La date de début doit précéder la date de fin.',
        { fields: { from: 'Période invalide.' } },
      );
    }
    // Factures retenues : celles de l'année académique choisie, sinon celles émises sur la période.
    const where: Prisma.InvoiceWhereInput = query.academicYearId
      ? { academicYearId: query.academicYearId }
      : { issueDate: { gte: fromIsoDate(from), lte: fromIsoDate(to) } };
    const [invoices, series, byMethod, refunded] = await Promise.all([
      this.repository.reportInvoices(where),
      this.repository.revenueSeries(from, to, query.granularity),
      this.repository.revenueByMethod(from, to),
      this.repository.refundedBetween(from, to),
    ]);
    let invoiced = 0n;
    let credited = 0n;
    let paid = 0n;
    let overdue = 0n;
    const programs = new Map<
      string,
      { id: string | null; name: string; invoiced: bigint; paid: bigint; outstanding: bigint }
    >();
    for (const inv of invoices) {
      invoiced += inv.total;
      credited += inv.creditedAmount;
      paid += inv.paidAmount;
      const balance = inv.total - inv.paidAmount - inv.creditedAmount;
      if (inv.status === 'issued' || inv.status === 'partially_paid') {
        const states = scheduleState(
          inv.installments.map((i) => ({ amount: i.amount, dueDate: isoDate(i.dueDate) })),
          inv.paidAmount,
          inv.creditedAmount,
          today,
        );
        overdue += states.filter((s) => s.overdue).reduce((s, x) => s + x.remaining, 0n);
      }
      const program =
        inv.enrollment?.program ??
        inv.structure?.program ??
        inv.student.enrollments[0]?.program ??
        null;
      const key = program?.id ?? '—';
      const p = programs.get(key) ?? {
        id: program?.id ?? null,
        name: program?.name ?? 'Sans formation',
        invoiced: 0n,
        paid: 0n,
        outstanding: 0n,
      };
      p.invoiced += inv.total - inv.creditedAmount;
      p.paid += inv.paidAmount;
      p.outstanding += balance;
      programs.set(key, p);
    }
    const received = series.reduce((s, r) => s + r.amount, 0n);
    return {
      from,
      to,
      granularity: query.granularity,
      invoiced: Number(invoiced),
      credited: Number(credited),
      collected: Number(received - refunded),
      refunded: Number(refunded),
      outstanding: Number(invoiced - credited - paid),
      overdue: Number(overdue),
      recoveryRate: recoveryRate(paid, invoiced, credited),
      series: series.map((r) => ({
        period: periodLabel(isoDate(r.period), query.granularity),
        amount: Number(r.amount),
        count: r.count,
      })),
      byMethod: byMethod.map((m) => ({
        methodLabel: m.label,
        amount: Number(m.amount),
        count: m.count,
      })),
      byProgram: [...programs.values()]
        .sort((a, b) => Number(b.invoiced - a.invoiced))
        .map((p) => ({
          programId: p.id,
          programName: p.name,
          invoiced: Number(p.invoiced),
          paid: Number(p.paid),
          outstanding: Number(p.outstanding),
        })),
    };
  }

  async pdf(query: FinanceReportQuery): Promise<GeneratedDocument> {
    const r = await this.summary(query);
    const fr = (d: string) => d.split('-').reverse().join('/');
    return this.documents.table({
      title: 'Situation financière',
      subtitle:
        `Du ${fr(r.from)} au ${fr(r.to)} — facturé ${formatFcfa(r.invoiced)}, encaissé ${formatFcfa(r.collected)}, ` +
        `reste dû ${formatFcfa(r.outstanding)}` +
        (r.recoveryRate !== null
          ? `, recouvrement ${r.recoveryRate.toLocaleString('fr-FR')} %`
          : ''),
      columns: ['Formation', 'Facturé (net des avoirs)', 'Réglé', 'Reste dû'],
      rows: r.byProgram.map((p) => [
        p.programName,
        formatFcfa(p.invoiced),
        formatFcfa(p.paid),
        formatFcfa(p.outstanding),
      ]),
      fileName: `situation-financiere-${r.from}-${r.to}.pdf`,
    });
  }

  /** Indicateurs du tableau de bord du directeur. */
  async kpis(): Promise<DashboardKpi[]> {
    const today = todayIso();
    const month = `${today.slice(0, 7)}-01`;
    const [year, current] = await Promise.all([
      this.summary({ granularity: 'month' }),
      this.summary({ from: month, to: today, granularity: 'day' }),
    ]);
    return [
      {
        key: 'finance-collected-month',
        label: 'Encaissé ce mois',
        value: current.collected,
        unit: 'fcfa',
        hint: `${current.series.reduce((s, p) => s + p.count, 0)} paiement(s)`,
        href: '/finances/tableaux',
      },
      {
        key: 'finance-outstanding',
        label: 'Reste dû (factures de l’année)',
        value: year.outstanding,
        unit: 'fcfa',
        hint: `dont ${formatFcfa(year.overdue)} en retard`,
        href: '/finances/impayes',
      },
      {
        key: 'finance-recovery',
        label: 'Taux de recouvrement',
        value: year.recoveryRate ?? 0,
        unit: 'percent',
        hint: `Facturé ${formatFcfa(year.invoiced - year.credited)} depuis le 1er janvier`,
        href: '/finances/tableaux',
      },
    ];
  }
}

function periodLabel(iso: string, unit: 'day' | 'month' | 'year'): string {
  if (unit === 'year') return iso.slice(0, 4);
  if (unit === 'month') return iso.slice(0, 7);
  return iso;
}
