import { Injectable, type OnModuleInit } from '@nestjs/common';
import { rate } from '../../core/workspace/indicators';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { GradesStatsRepository } from './grades-stats.repository';

const round2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

/** Indicateur pédagogique du module 12 : moyennes par matière (rapports, tableau de bord). */
@Injectable()
export class GradesIndicators implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly stats: GradesStatsRepository,
  ) {}

  onModuleInit(): void {
    this.registry.addIndicator({
      code: 'grades.subject_averages',
      label: 'Moyennes par matière',
      description:
        'Moyenne, extrêmes et part des étudiants qui valident chaque matière, d’après les moyennes calculées de l’année.',
      category: 'academic',
      module: 'grades',
      permission: 'reporting.academic.read',
      unit: 'average',
      kind: 'table',
      filters: ['academicYearId', 'campusId', 'programId', 'levelId'],
      dashboard: { size: 'wide' },
      compute: async (scope) => ({
        kind: 'table',
        columns: [
          { key: 'code', label: 'Code', unit: 'text' },
          { key: 'name', label: 'Matière', unit: 'text' },
          { key: 'students', label: 'Étudiants', unit: 'count' },
          { key: 'average', label: 'Moyenne', unit: 'average' },
          { key: 'min', label: 'Min.', unit: 'average' },
          { key: 'max', label: 'Max.', unit: 'average' },
          { key: 'validatedRate', label: 'Validée', unit: 'percent' },
        ],
        rows: scope.year
          ? (await this.stats.subjectAverages(scope)).map((r) => ({
              code: r.code,
              name: r.name,
              students: r.students,
              average: round2(r.average),
              min: round2(r.min),
              max: round2(r.max),
              validatedRate: rate(r.validated, r.students),
            }))
          : [],
      }),
    });
  }
}
