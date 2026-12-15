import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
  DELIBERATION_DECISION_LABELS,
  type DeliberationDecision,
  type IndicatorResult,
} from '@educore/validation';
import { perScope, rate } from '../../core/workspace/indicators';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { DeliberationsStatsRepository } from './deliberations-stats.repository';

const FILTERS = ['academicYearId', 'campusId', 'programId', 'levelId'] as const;
const NO_YEAR: IndicatorResult = { kind: 'metric', value: null, hint: 'Aucune année académique' };
const round2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

/** Indicateurs pédagogiques du module 13 (résultats officiels) pour les rapports et le tableau de bord. */
@Injectable()
export class DeliberationsIndicators implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly stats: DeliberationsStatsRepository,
  ) {}

  onModuleInit(): void {
    const base = {
      category: 'academic',
      module: 'deliberations',
      permission: 'reporting.academic.read',
      filters: FILTERS,
    } as const;
    const outcomes = perScope((scope) => this.stats.outcomes(scope));
    const basis = (total: number) =>
      total === 0 ? 'Aucun résultat validé' : `sur ${total} résultat(s) validé(s)`;

    this.registry.addIndicator({
      ...base,
      code: 'results.success_rate',
      label: 'Taux de réussite',
      description:
        'Admis et validations conditionnelles parmi les résultats validés (délibération annuelle, sinon dernière période ; le rattrapage remplace la session normale).',
      unit: 'percent',
      kind: 'metric',
      dashboard: { size: 'kpi', defaultRank: 4 },
      href: '/deliberations',
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const o = await outcomes(scope);
        return { kind: 'metric', value: rate(o.success, o.total), hint: basis(o.total) };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'results.trained',
      label: 'Étudiants formés',
      description:
        'Étudiants admis au dernier niveau de leur formation, toutes années confondues (délibérations annuelles validées, promotions importées comprises).',
      unit: 'count',
      kind: 'metric',
      filters: ['campusId', 'programId'],
      // Juste après l'effectif de l'année (rang 1).
      dashboard: { size: 'kpi', defaultRank: 1.5 },
      href: '/releves',
      compute: async (scope) => {
        const rows = await this.stats.trained(scope);
        const total = rows.reduce((n, r) => n + r.value, 0);
        return {
          kind: 'metric',
          value: total,
          hint:
            rows.length > 1
              ? rows.map((r) => `${r.label} : ${r.value}`).join(' · ')
              : 'depuis la première promotion',
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'results.trained_by_campus',
      label: 'Étudiants formés par campus',
      description:
        'Étudiants formés (toutes années confondues), par campus de leur dernière classe.',
      unit: 'count',
      kind: 'breakdown',
      chart: 'bar',
      filters: ['programId'],
      dashboard: { size: 'chart' },
      compute: async (scope) => ({ kind: 'breakdown', rows: await this.stats.trained(scope) }),
    });
    this.registry.addIndicator({
      ...base,
      code: 'results.failure_rate',
      label: 'Taux d’échec',
      description:
        'Ajournés et redoublants parmi les résultats validés (les étudiants encore en rattrapage n’y sont pas).',
      unit: 'percent',
      kind: 'metric',
      dashboard: { size: 'kpi' },
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const o = await outcomes(scope);
        return {
          kind: 'metric',
          value: rate(o.failure, o.total),
          hint: o.retake ? `${o.retake} étudiant(s) en rattrapage` : basis(o.total),
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'results.by_decision',
      label: 'Résultats académiques',
      description: 'Décisions du jury sur les résultats validés de l’année.',
      unit: 'count',
      kind: 'breakdown',
      chart: 'donut',
      dashboard: { size: 'chart', defaultRank: 13 },
      compute: async (scope) => {
        if (!scope.year) return { kind: 'breakdown', rows: [] };
        const o = await outcomes(scope);
        const order = Object.keys(DELIBERATION_DECISION_LABELS);
        return {
          kind: 'breakdown',
          rows: o.byDecision
            .sort((a, b) => order.indexOf(a.decision) - order.indexOf(b.decision))
            .map((r) => ({
              key: r.decision,
              label: DELIBERATION_DECISION_LABELS[r.decision as DeliberationDecision] ?? r.decision,
              value: r.value,
            })),
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'results.period_validation_rate',
      label: 'Taux de validation des semestres',
      description:
        'Semestres (ou périodes) validés par les étudiants, sur les délibérations de période validées ; le rattrapage l’emporte.',
      unit: 'percent',
      kind: 'metric',
      dashboard: { size: 'kpi' },
      compute: async (scope) => {
        if (!scope.year) return NO_YEAR;
        const v = await this.stats.periodValidation(scope);
        return {
          kind: 'metric',
          value: rate(v.validated, v.total),
          hint: `${v.validated} validé(s) sur ${v.total}`,
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'results.class_averages',
      label: 'Moyennes par classe',
      description:
        'Moyenne générale, extrêmes et réussite de chaque classe sur sa délibération de référence validée.',
      unit: 'average',
      kind: 'table',
      dashboard: { size: 'wide' },
      compute: async (scope) => ({
        kind: 'table',
        columns: [
          { key: 'className', label: 'Classe', unit: 'text' },
          { key: 'program', label: 'Formation', unit: 'text' },
          { key: 'level', label: 'Niveau', unit: 'text' },
          { key: 'reference', label: 'Délibération', unit: 'text' },
          { key: 'students', label: 'Étudiants', unit: 'count' },
          { key: 'average', label: 'Moyenne', unit: 'average' },
          { key: 'min', label: 'Min.', unit: 'average' },
          { key: 'max', label: 'Max.', unit: 'average' },
          { key: 'successRate', label: 'Réussite', unit: 'percent' },
        ],
        rows: scope.year
          ? (await this.stats.classAverages(scope)).map((r) => ({
              className: r.className,
              program: r.program,
              level: r.level,
              reference: r.reference,
              students: r.students,
              average: round2(r.average),
              min: round2(r.min),
              max: round2(r.max),
              successRate: rate(r.success, r.students),
            }))
          : [],
      }),
    });
  }
}
