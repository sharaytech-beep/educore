import { Injectable, type OnModuleInit } from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import type { IndicatorResult } from '@educore/validation';
import {
  monthlySeries,
  perScope,
  rate,
  type IndicatorScope,
} from '../../core/workspace/indicators';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { FinanceStatsRepository, structural } from './finance-stats.repository';

const YEAR_FILTERS = ['academicYearId', 'campusId', 'programId', 'levelId'] as const;
const CASH_FILTERS = [...YEAR_FILTERS, 'period'] as const;
const NO_YEAR: IndicatorResult = { kind: 'metric', value: null, hint: 'Aucune année académique' };
const fr = (iso: string) => iso.split('-').reverse().join('/');

/** Période des encaissements : celle du filtre, sinon l'année (jusqu'à aujourd'hui pour les courbes). */
function cashRange(scope: IndicatorScope, untilToday = false): { from: string; to: string } {
  if (scope.period) return scope.period;
  const to =
    untilToday && scope.today < scope.to && scope.today >= scope.from ? scope.today : scope.to;
  return { from: scope.from, to };
}

/** Indicateurs financiers des modules 14 et 15 pour les rapports et le tableau de bord (module 18). */
@Injectable()
export class FinanceIndicators implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly stats: FinanceStatsRepository,
  ) {}

  /** Encaissé net sur une période (remboursements déduits sans filtre de structure). */
  private async collected(scope: IndicatorScope, from: string, to: string) {
    const [rows, refunded] = await Promise.all([
      this.stats.cash(scope, from, to, 'total'),
      structural(scope) ? Promise.resolve(0n) : this.stats.refunded(scope, from, to),
    ]);
    const gross = rows[0]?.amount ?? 0n;
    return { amount: gross - refunded, count: rows[0]?.count ?? 0, refunded };
  }

  onModuleInit(): void {
    const base = {
      category: 'finance',
      module: 'finance',
      permission: 'reporting.finance.read',
    } as const;
    const invoiced = perScope((scope) => this.stats.invoiced(scope));
    const overdue = perScope((scope) => this.stats.overdue(scope));

    this.registry.addIndicator({
      ...base,
      code: 'finance.revenue',
      label: 'Chiffre d’affaires scolaire',
      description: 'Montant des factures émises pour l’année, net des avoirs.',
      unit: 'fcfa',
      kind: 'metric',
      filters: YEAR_FILTERS,
      dashboard: { size: 'kpi' },
      href: '/finances/factures',
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const v = await invoiced(scope);
        return {
          kind: 'metric',
          value: Number(v.invoiced - v.credited),
          hint: `${v.count} facture(s), ${formatFcfa(v.credited)} d’avoirs`,
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.collected',
      label: 'Montant encaissé',
      description:
        'Paiements valides reçus sur la période, remboursements versés déduits ; avec un filtre de formation, de niveau ou de campus : sommes affectées aux factures de la sélection.',
      unit: 'fcfa',
      kind: 'metric',
      filters: CASH_FILTERS,
      dashboard: { size: 'kpi', defaultRank: 8 },
      href: '/finances/paiements',
      compute: async (scope) => {
        const range = cashRange(scope);
        const c = await this.collected(scope, range.from, range.to);
        return {
          kind: 'metric',
          value: Number(c.amount),
          hint: `${c.count} paiement(s) du ${fr(range.from)} au ${fr(range.to)}`,
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.collected_month',
      label: 'Recettes du mois',
      description: 'Encaissé net depuis le 1er du mois en cours.',
      unit: 'fcfa',
      kind: 'metric',
      filters: [],
      inReports: false,
      dashboard: { size: 'kpi', defaultRank: 5 },
      href: '/finances/tableaux',
      compute: async (scope) => {
        const month = { ...scope, programId: null, levelId: null, campusId: null };
        const c = await this.collected(month, `${scope.today.slice(0, 7)}-01`, scope.today);
        return { kind: 'metric', value: Number(c.amount), hint: `${c.count} paiement(s)` };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.outstanding',
      label: 'Impayés',
      description:
        'Restant dû sur les factures émises de l’année (net des avoirs et des paiements).',
      unit: 'fcfa',
      kind: 'metric',
      filters: YEAR_FILTERS,
      dashboard: { size: 'kpi', defaultRank: 6 },
      href: '/finances/impayes',
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const [v, late] = await Promise.all([invoiced(scope), overdue(scope)]);
        return {
          kind: 'metric',
          value: Number(v.outstanding),
          hint: `dont ${formatFcfa(late)} en retard`,
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.overdue',
      label: 'Montant en retard',
      description: 'Part du restant dû dont l’échéance est passée.',
      unit: 'fcfa',
      kind: 'metric',
      filters: YEAR_FILTERS,
      dashboard: { size: 'kpi' },
      href: '/finances/impayes',
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const [v, late] = await Promise.all([invoiced(scope), overdue(scope)]);
        return {
          kind: 'metric',
          value: Number(late),
          hint: `${rate(late, v.outstanding) ?? 0} % du restant dû`,
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.recovery_rate',
      label: 'Taux de recouvrement',
      description: 'Réglé sur les factures de l’année, rapporté au facturé net des avoirs.',
      unit: 'percent',
      kind: 'metric',
      filters: YEAR_FILTERS,
      dashboard: { size: 'kpi', defaultRank: 7 },
      href: '/finances/tableaux',
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const v = await invoiced(scope);
        return {
          kind: 'metric',
          value: rate(v.paid, v.invoiced - v.credited),
          hint: `${formatFcfa(v.paid)} réglés sur ${formatFcfa(v.invoiced - v.credited)}`,
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.monthly',
      label: 'Recettes mensuelles',
      description: 'Encaissements par mois sur l’année (ou la période choisie).',
      unit: 'fcfa',
      kind: 'series',
      chart: 'bar',
      filters: CASH_FILTERS,
      dashboard: { size: 'chart', defaultRank: 12 },
      compute: async (scope) => {
        const range = cashRange(scope, true);
        const rows = await this.stats.cash(scope, range.from, range.to, 'month');
        return monthlySeries(
          range.from,
          range.to,
          rows.map((r) => ({ period: r.key, value: Number(r.amount) })),
        );
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.by_method',
      label: 'Recettes par mode de paiement',
      description: 'Encaissements de la période, par mode de paiement.',
      unit: 'fcfa',
      kind: 'breakdown',
      chart: 'donut',
      filters: CASH_FILTERS,
      dashboard: { size: 'chart' },
      compute: async (scope) => {
        const range = cashRange(scope);
        const rows = await this.stats.cash(scope, range.from, range.to, 'method');
        return {
          kind: 'breakdown',
          rows: rows
            .map((r) => ({ key: r.key, label: r.key, value: Number(r.amount) }))
            .sort((a, b) => b.value - a.value),
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.by_fee_type',
      label: 'Répartition des recettes par type de frais',
      description: 'Montants facturés sur l’année par type de frais (avant remises et avoirs).',
      unit: 'fcfa',
      kind: 'breakdown',
      chart: 'bar',
      filters: YEAR_FILTERS,
      dashboard: { size: 'chart' },
      compute: async (scope) => ({
        kind: 'breakdown',
        rows: scope.year
          ? (await this.stats.byFeeType(scope)).map((r) => ({
              key: r.key,
              label: r.label,
              value: Number(r.amount),
            }))
          : [],
      }),
    });
    this.registry.addIndicator({
      ...base,
      code: 'finance.by_program',
      label: 'Situation par formation',
      description: 'Facturé net des avoirs, réglé, restant dû et recouvrement de chaque formation.',
      unit: 'fcfa',
      kind: 'table',
      filters: YEAR_FILTERS,
      dashboard: { size: 'wide' },
      compute: async (scope) => ({
        kind: 'table',
        columns: [
          { key: 'program', label: 'Formation', unit: 'text' },
          { key: 'invoiced', label: 'Facturé net', unit: 'fcfa' },
          { key: 'paid', label: 'Réglé', unit: 'fcfa' },
          { key: 'outstanding', label: 'Restant dû', unit: 'fcfa' },
          { key: 'recovery', label: 'Recouvrement', unit: 'percent' },
        ],
        rows: scope.year
          ? (await this.stats.byProgram(scope)).map((r) => ({
              program: r.program,
              invoiced: Number(r.invoiced),
              paid: Number(r.paid),
              outstanding: Number(r.outstanding),
              recovery: rate(r.paid, r.invoiced),
            }))
          : [],
      }),
    });
    this.registry.addIndicator({
      ...base,
      code: 'activity.payments',
      label: 'Derniers paiements',
      description: 'Derniers paiements valides enregistrés.',
      unit: 'fcfa',
      kind: 'list',
      filters: [],
      inReports: false,
      dashboard: { size: 'wide', defaultRank: 21 },
      href: '/finances/paiements',
      compute: async () => ({
        kind: 'list',
        items: (await this.stats.latestPayments(6)).map((p) => ({
          id: p.id,
          title: `${p.student.lastName.toUpperCase()} ${p.student.firstName}`,
          subtitle: `${p.reference} · ${p.method.label}`,
          at: p.paidOn.toISOString().slice(0, 10),
          href: `/finances/paiements/${p.id}`,
          amount: Number(p.amount),
        })),
      }),
    });
  }
}
