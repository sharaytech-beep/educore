import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
  APPLICATION_STATUS_LABELS,
  DECISION_LABELS,
  type ApplicationStatus,
  type IndicatorResult,
} from '@educore/validation';
import { monthlySeries, perScope, rate } from '../../core/workspace/indicators';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { AdmissionsStatsRepository } from './admissions-stats.repository';
import { AdmissionsRepository } from './admissions.repository';

const FILTERS = ['academicYearId', 'programId', 'levelId', 'period'] as const;
const NO_YEAR: IndicatorResult = { kind: 'metric', value: null, hint: 'Aucune année académique' };

/** Indicateurs administratifs du module 06 (candidatures) pour les rapports et le tableau de bord (module 18). */
@Injectable()
export class AdmissionsIndicators implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly stats: AdmissionsStatsRepository,
    private readonly repository: AdmissionsRepository,
  ) {}

  onModuleInit(): void {
    const base = {
      category: 'admin',
      module: 'admissions',
      permission: 'reporting.admin.read',
    } as const;
    const counts = perScope((scope) => this.stats.counts(scope));

    this.registry.addIndicator({
      ...base,
      code: 'admissions.applications',
      label: 'Candidatures',
      description:
        'Candidatures déposées dans les campagnes de l’année (hors brouillons et annulations).',
      unit: 'count',
      kind: 'metric',
      filters: FILTERS,
      dashboard: { size: 'kpi' },
      href: '/admissions',
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const c = await counts(scope);
        return { kind: 'metric', value: c.total, hint: `${c.pending} en attente de décision` };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'admissions.pending',
      label: 'Candidatures en attente',
      description:
        'Candidatures déposées qui attendent une décision (étude, pièces, paiement des frais).',
      unit: 'count',
      kind: 'metric',
      filters: FILTERS,
      dashboard: { size: 'kpi', defaultRank: 3 },
      href: '/admissions',
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const c = await counts(scope);
        return { kind: 'metric', value: c.pending, hint: `sur ${c.total} candidature(s)` };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'admissions.admission_rate',
      label: 'Taux d’admission',
      description:
        'Candidats admis parmi les candidatures qui ont reçu une décision (admis, refusés, liste d’attente).',
      unit: 'percent',
      kind: 'metric',
      filters: FILTERS,
      dashboard: { size: 'kpi' },
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const c = await counts(scope);
        return {
          kind: 'metric',
          value: rate(c.accepted, c.decided),
          hint: `${c.accepted} admis sur ${c.decided} décision(s)`,
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'admissions.by_status',
      label: 'Candidatures par statut',
      description: 'Candidatures déposées de l’année, par statut.',
      unit: 'count',
      kind: 'breakdown',
      chart: 'bar',
      filters: FILTERS,
      dashboard: { size: 'chart' },
      compute: async (scope) => ({
        kind: 'breakdown',
        rows: scope.year
          ? (await this.stats.byStatus(scope)).map((r) => ({
              key: r.status,
              label: APPLICATION_STATUS_LABELS[r.status as ApplicationStatus] ?? r.status,
              value: r.value,
            }))
          : [],
      }),
    });
    this.registry.addIndicator({
      ...base,
      code: 'admissions.by_program',
      label: 'Candidatures par formation',
      description: 'Candidatures déposées de l’année, par formation demandée.',
      unit: 'count',
      kind: 'breakdown',
      chart: 'bar',
      filters: FILTERS,
      dashboard: { size: 'chart' },
      compute: async (scope) => ({
        kind: 'breakdown',
        rows: scope.year ? await this.stats.byProgram(scope) : [],
      }),
    });
    this.registry.addIndicator({
      ...base,
      code: 'admissions.monthly',
      label: 'Candidatures reçues par mois',
      description: 'Candidatures déposées pour l’année, par mois de dépôt.',
      unit: 'count',
      kind: 'series',
      chart: 'bar',
      filters: FILTERS,
      dashboard: { size: 'chart' },
      compute: async (scope) => {
        if (!scope.year) return { kind: 'series', points: [] };
        const rows = await this.stats.byMonth(scope);
        if (rows.length === 0) return { kind: 'series', points: [] };
        const last =
          scope.today.slice(0, 7) > rows.at(-1)!.period ? scope.today : `${rows.at(-1)!.period}-01`;
        return monthlySeries(`${rows[0]!.period}-01`, last, rows);
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'admissions.to_decide',
      label: 'Décisions à valider',
      description:
        'Décisions d’admission proposées qui attendent leur validation (toutes campagnes).',
      unit: 'count',
      kind: 'metric',
      filters: [],
      inReports: false,
      dashboard: { size: 'kpi' },
      href: '/admissions?statut=under_review',
      compute: async () => {
        const k = await this.repository.kpis();
        return { kind: 'metric', value: k.toDecide, hint: `${k.accepted} admis à inscrire` };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'activity.admissions',
      label: 'Dernières admissions',
      description: 'Dernières décisions d’admission validées.',
      unit: 'count',
      kind: 'list',
      filters: [],
      inReports: false,
      dashboard: { size: 'wide', defaultRank: 22 },
      href: '/admissions',
      compute: async () => ({
        kind: 'list',
        items: (await this.stats.latestDecisions(6)).map((d) => ({
          id: d.id,
          title: `${d.application.lastName.toUpperCase()} ${d.application.firstName}`,
          subtitle: [DECISION_LABELS[d.decision], d.application.number, d.application.program?.name]
            .filter(Boolean)
            .join(' · '),
          at: d.validatedAt?.toISOString() ?? null,
          href: `/admissions/candidatures/${d.application.id}`,
        })),
      }),
    });
  }
}
