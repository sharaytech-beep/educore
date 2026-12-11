import { Injectable, OnModuleInit } from '@nestjs/common';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { AcademicYearsService } from '../institution/academic-years.service';
import { StructureRepository } from './structure.repository';
import { StructureService } from './structure.service';

/** Contributions du module 04 : recherche (formations, matières, classes) et indicateurs du tableau de bord. */
@Injectable()
export class AcademicsWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly structure: StructureService,
    private readonly repository: StructureRepository,
    private readonly years: AcademicYearsService,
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
          href: `/academique?formation=${p.id}`,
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
    this.registry.addDashboard({
      permission: 'academics.structure.read',
      kpis: async () => {
        const year = await this.years.activeWithPeriods();
        const counts = await this.repository.counts(year?.id ?? null);
        return [
          {
            key: 'programs',
            label: 'Formations',
            value: counts.programs,
            hint: `${counts.subjects} matière(s) au catalogue`,
            href: '/academique',
          },
          {
            key: 'classes',
            label: 'Classes',
            value: counts.classes,
            hint: year ? `Année ${year.name}` : 'Aucune année de travail',
            href: '/academique/classes',
          },
        ];
      },
      breakdowns: async () => {
        const rows = await this.repository.programsByDegree();
        return [
          {
            key: 'programs-by-degree',
            label: 'Formations par diplôme',
            rows: rows
              .map((r) => ({ label: r.name, value: r._count.programs }))
              .filter((r) => r.value > 0),
          },
        ];
      },
    });
  }
}
