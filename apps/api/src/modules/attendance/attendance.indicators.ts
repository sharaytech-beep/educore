import { Injectable, type OnModuleInit } from '@nestjs/common';
import { monthLabel, perScope, rate } from '../../core/workspace/indicators';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { AttendanceStatsRepository } from './attendance-stats.repository';

const FILTERS = ['academicYearId', 'campusId', 'programId', 'levelId', 'period'] as const;

/** Indicateurs pédagogiques du module 11 (présences) pour les rapports et le tableau de bord (module 18). */
@Injectable()
export class AttendanceIndicators implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly stats: AttendanceStatsRepository,
  ) {}

  onModuleInit(): void {
    const base = {
      category: 'academic',
      module: 'attendance',
      permission: 'reporting.academic.read',
      filters: FILTERS,
    } as const;
    const totals = perScope((scope) => this.stats.totals(scope));

    this.registry.addIndicator({
      ...base,
      code: 'attendance.presence_rate',
      label: 'Taux de présence',
      description: 'Présents et retardataires parmi les lignes d’appel des séances de l’année.',
      unit: 'percent',
      kind: 'metric',
      dashboard: { size: 'kpi' },
      href: '/presences/statistiques',
      compute: async (scope) => {
        if (!scope.year) return { kind: 'metric', value: null, hint: 'Aucune année académique' };
        const t = await totals(scope);
        return {
          kind: 'metric',
          value: rate(t.present, t.total),
          hint:
            t.total === 0
              ? 'Aucun appel enregistré'
              : `${t.absent + t.excused} absence(s), dont ${t.excused} justifiée(s)`,
        };
      },
    });
    this.registry.addIndicator({
      ...base,
      code: 'attendance.monthly',
      label: 'Évolution de la présence',
      description: 'Taux de présence par mois.',
      unit: 'percent',
      kind: 'series',
      chart: 'line',
      dashboard: { size: 'chart' },
      compute: async (scope) => ({
        kind: 'series',
        points: scope.year
          ? (await this.stats.byMonth(scope)).map((r) => ({
              period: r.period,
              label: monthLabel(r.period),
              value: rate(r.present, r.total) ?? 0,
            }))
          : [],
      }),
    });
    this.registry.addIndicator({
      ...base,
      code: 'attendance.by_class',
      label: 'Présence par classe',
      description: 'Séances faites, taux de présence et absences de chaque classe.',
      unit: 'percent',
      kind: 'table',
      dashboard: { size: 'wide' },
      compute: async (scope) => ({
        kind: 'table',
        columns: [
          { key: 'name', label: 'Classe', unit: 'text' },
          { key: 'program', label: 'Formation', unit: 'text' },
          { key: 'sessions', label: 'Séances', unit: 'count' },
          { key: 'presenceRate', label: 'Présence', unit: 'percent' },
          { key: 'absent', label: 'Absences', unit: 'count' },
          { key: 'excused', label: 'Justifiées', unit: 'count' },
        ],
        rows: scope.year
          ? (await this.stats.byClass(scope)).map((r) => ({
              name: r.name,
              program: r.program,
              sessions: r.sessions,
              presenceRate: rate(r.present, r.total),
              absent: r.absent + r.excused,
              excused: r.excused,
            }))
          : [],
      }),
    });
  }
}
