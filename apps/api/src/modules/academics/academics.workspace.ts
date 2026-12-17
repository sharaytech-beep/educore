import { Injectable, OnModuleInit } from '@nestjs/common';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { StructureRepository } from './structure.repository';
import { StructureService } from './structure.service';

/** Contributions du module 04 : recherche (formations, matières, classes) et indicateurs du tableau de bord. */
@Injectable()
export class AcademicsWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly structure: StructureService,
    private readonly repository: StructureRepository,
  ) {}

  onModuleInit(): void {
    const page = (q: string, limit: number) => ({
      q,
      page: 1,
      pageSize: limit,
      includeArchived: false,
    });
    this.registry.addSearch({
      label: 'Formations',
      permission: 'academics.structure.read',
      search: async (q, limit) =>
        (await this.structure.listPrograms(page(q, limit))).data.map((p) => ({
          id: p.id,
          title: p.name,
          subtitle: [p.code, p.degreeName].join(' · '),
          href: `/academique/diplomes?formation=${p.id}`,
        })),
    });
    this.registry.addSearch({
      label: 'Matières',
      permission: 'academics.structure.read',
      search: async (q, limit) =>
        (await this.structure.listSubjects(page(q, limit))).data.map((s) => ({
          id: s.id,
          title: s.name,
          subtitle: s.code,
          href: `/academique/matieres?q=${encodeURIComponent(s.code)}`,
        })),
    });
    this.registry.addSearch({
      label: 'Classes',
      permission: 'academics.structure.read',
      search: async (q, limit) =>
        (await this.structure.listClasses(page(q, limit))).data.map((c) => ({
          id: c.id,
          title: c.name,
          subtitle: [c.programName, c.levelName, c.academicYearName].join(' · '),
          href: `/academique/classes?annee=${c.academicYearId}`,
        })),
    });
    const structure = {
      category: 'admin',
      module: 'academics',
      permission: 'dashboard.director.read',
      unit: 'count',
      filters: [],
      inReports: false,
    } as const;
    this.registry.addIndicator({
      ...structure,
      code: 'academics.programs',
      label: 'Formations',
      description: 'Formations ouvertes et matières au catalogue.',
      kind: 'metric',
      dashboard: { size: 'kpi' },
      href: '/academique',
      compute: async () => {
        const counts = await this.repository.counts(null);
        return {
          kind: 'metric',
          value: counts.programs,
          hint: `${counts.subjects} matière(s) au catalogue`,
        };
      },
    });
    this.registry.addIndicator({
      ...structure,
      code: 'academics.classes',
      label: 'Classes',
      description: 'Classes de l’année.',
      kind: 'metric',
      filters: ['academicYearId'],
      dashboard: { size: 'kpi' },
      href: '/academique/classes',
      compute: async (scope) => {
        const counts = await this.repository.counts(scope.year?.id ?? null);
        return {
          kind: 'metric',
          value: counts.classes,
          hint: scope.year ? `Année ${scope.year.name}` : 'Aucune année de travail',
        };
      },
    });
    this.registry.addIndicator({
      ...structure,
      code: 'academics.programs_by_degree',
      label: 'Formations par diplôme',
      description: 'Nombre de formations préparant chaque diplôme.',
      kind: 'breakdown',
      chart: 'bar',
      dashboard: { size: 'chart' },
      compute: async () => ({
        kind: 'breakdown',
        rows: (await this.repository.programsByDegree())
          .map((r) => ({ key: r.id, label: r.name, value: r._count.programs }))
          .filter((r) => r.value > 0),
      }),
    });
  }
}
