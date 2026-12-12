import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { IndicatorResult } from '@educore/validation';
import { monthlySeries, perScope, rate } from '../../core/workspace/indicators';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { StudentsStatsRepository } from './students-stats.repository';

const STRUCTURE = ['academicYearId', 'campusId', 'programId', 'levelId'] as const;
const WITH_PERIOD = [...STRUCTURE, 'period'] as const;
const EMPTY_METRIC: IndicatorResult = {
  kind: 'metric',
  value: null,
  hint: 'Aucune année académique',
};

/** Indicateurs administratifs du module 07 (effectifs) pour les rapports et le tableau de bord (module 18). */
@Injectable()
export class StudentsIndicators implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly stats: StudentsStatsRepository,
  ) {}

  onModuleInit(): void {
    const admin = {
      category: 'admin',
      module: 'students',
      permission: 'reporting.admin.read',
    } as const;
    const counts = perScope((scope) => this.stats.headcounts(scope));

    this.registry.addIndicator({
      ...admin,
      code: 'students.enrolled',
      label: 'Effectif total',
      description: 'Étudiants inscrits sur l’année (inscriptions non annulées).',
      unit: 'count',
      kind: 'metric',
      filters: STRUCTURE,
      dashboard: { size: 'kpi', defaultRank: 1 },
      href: '/etudiants',
      compute: async (scope) => {
        if (!scope.year) return EMPTY_METRIC;
        const c = await counts(scope);
        return {
          kind: 'metric',
          value: c.enrolled,
          hint: `${c.female} femme(s), ${c.male} homme(s)`,
        };
      },
    });
    this.registry.addIndicator({
      ...admin,
      code: 'students.new',
      label: 'Nouveaux étudiants',
      description: 'Étudiants en première inscription sur l’année (ou sur la période choisie).',
      unit: 'count',
      kind: 'metric',
      filters: WITH_PERIOD,
      dashboard: { size: 'kpi', defaultRank: 2 },
      href: '/etudiants',
      compute: async (scope) => {
        if (!scope.year) return EMPTY_METRIC;
        const c = await counts(scope);
        return {
          kind: 'metric',
          value: c.fresh,
          hint: `${rate(c.fresh, c.enrolled) ?? 0} % de l’effectif`,
        };
      },
    });
    this.registry.addIndicator({
      ...admin,
      code: 'students.active',
      label: 'Étudiants actifs',
      description: 'Étudiants au statut actif dont l’inscription de l’année est en cours.',
      unit: 'count',
      kind: 'metric',
      filters: STRUCTURE,
      dashboard: { size: 'kpi' },
      href: '/etudiants?statut=active',
      compute: async (scope) => {
        if (!scope.year) return EMPTY_METRIC;
        const c = await counts(scope);
        return {
          kind: 'metric',
          value: c.active,
          hint: `sur ${c.enrolled} inscrit(s)`,
        };
      },
    });
    this.registry.addIndicator({
      ...admin,
      code: 'students.graduated',
      label: 'Étudiants diplômés',
      description:
        'Étudiants inscrits sur l’année passés au statut « diplômé » (sur la période choisie, le cas échéant).',
      unit: 'count',
      kind: 'metric',
      filters: WITH_PERIOD,
      dashboard: { size: 'kpi' },
      href: '/etudiants?statut=graduated',
      compute: async (scope) => {
        if (!scope.year) return EMPTY_METRIC;
        const c = await counts(scope);
        return {
          kind: 'metric',
          value: c.graduated,
          hint: `${rate(c.graduated, c.enrolled) ?? 0} % de l’effectif`,
        };
      },
    });
    this.registry.addIndicator({
      category: 'academic',
      module: 'students',
      permission: 'reporting.academic.read',
      code: 'students.dropout_rate',
      label: 'Taux d’abandon',
      description:
        'Part des inscrits de l’année passés au statut « abandon » (sur la période choisie, le cas échéant).',
      unit: 'percent',
      kind: 'metric',
      filters: WITH_PERIOD,
      dashboard: { size: 'kpi' },
      compute: async (scope) => {
        if (!scope.year) return EMPTY_METRIC;
        const c = await counts(scope);
        return {
          kind: 'metric',
          value: rate(c.dropped, c.enrolled),
          hint: `${c.dropped} abandon(s) sur ${c.enrolled} inscrit(s)`,
        };
      },
    });

    const breakdown = (
      code: string,
      by: 'program' | 'level' | 'sex' | 'campus',
      label: string,
      chart: 'bar' | 'donut',
      rank?: number,
    ) =>
      this.registry.addIndicator({
        ...admin,
        code,
        label,
        description: `${label} : étudiants distincts inscrits sur l’année.`,
        unit: 'count',
        kind: 'breakdown',
        chart,
        filters: STRUCTURE,
        dashboard: { size: 'chart', defaultRank: rank },
        compute: async (scope) =>
          scope.year
            ? { kind: 'breakdown', rows: await this.stats.breakdown(scope, by) }
            : { kind: 'breakdown', rows: [] },
      });
    breakdown('students.by_program', 'program', 'Répartition par formation', 'bar', 11);
    breakdown('students.by_level', 'level', 'Répartition par niveau', 'bar', 14);
    breakdown('students.by_sex', 'sex', 'Répartition par sexe', 'donut');
    breakdown('students.by_campus', 'campus', 'Répartition par campus', 'bar');

    this.registry.addIndicator({
      ...admin,
      code: 'students.enrollment_trend',
      label: 'Évolution des inscriptions',
      description:
        'Inscriptions et réinscriptions de l’année par mois de la date d’inscription (inscriptions principales).',
      unit: 'count',
      kind: 'series',
      chart: 'area',
      filters: WITH_PERIOD,
      dashboard: { size: 'chart', defaultRank: 10 },
      compute: async (scope) => {
        if (!scope.year) return { kind: 'series', points: [] };
        const range = scope.period ?? (await this.stats.enrollmentRange(scope));
        if (!range) return { kind: 'series', points: [] };
        return monthlySeries(
          range.from,
          range.to,
          await this.stats.enrollmentsByMonth(scope, range.from, range.to),
        );
      },
    });

    this.registry.addIndicator({
      ...admin,
      code: 'activity.students',
      label: 'Nouveaux étudiants',
      description: 'Dernières premières inscriptions de l’année.',
      unit: 'count',
      kind: 'list',
      filters: STRUCTURE,
      inReports: false,
      dashboard: { size: 'wide', defaultRank: 20 },
      href: '/etudiants',
      compute: async (scope) => {
        if (!scope.year) return { kind: 'list', items: [] };
        const rows = await this.stats.latestNew(scope, 6);
        return {
          kind: 'list',
          items: rows.map((r) => ({
            id: r.id,
            title: `${r.last_name.toUpperCase()} ${r.first_name}`,
            subtitle: `${r.matricule} · ${r.program} · ${r.level}`,
            at: r.enrolled_on.toISOString().slice(0, 10),
            href: `/etudiants/${r.student_id}`,
          })),
        };
      },
    });
  }
}
