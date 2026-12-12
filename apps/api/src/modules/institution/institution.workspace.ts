import { Injectable, OnModuleInit } from '@nestjs/common';
import { perScope } from '../../core/workspace/indicators';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { SitesService } from './sites.service';

const first = (q: string, limit: number) => ({
  q,
  page: 1,
  pageSize: limit,
  includeArchived: false,
});

/** Contributions du module établissement à la recherche globale et au tableau de bord. */
@Injectable()
export class InstitutionWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly sites: SitesService,
  ) {}

  onModuleInit(): void {
    this.registry.addSearch({
      label: 'Campus',
      permission: 'institution.settings.read',
      search: async (q, limit) =>
        (await this.sites.listCampuses(first(q, limit))).data.map((c) => ({
          id: c.id,
          title: c.name,
          subtitle: [c.code, c.city].filter(Boolean).join(' · ') || null,
          href: '/etablissement/campus',
        })),
    });
    this.registry.addSearch({
      label: 'Départements',
      permission: 'institution.settings.read',
      search: async (q, limit) =>
        (await this.sites.listDepartments(first(q, limit))).data.map((d) => ({
          id: d.id,
          title: d.name,
          subtitle: `${d.code} · ${d.campusName}`,
          href: '/etablissement/campus',
        })),
    });
    this.registry.addSearch({
      label: 'Salles',
      permission: 'institution.settings.read',
      search: async (q, limit) =>
        (await this.sites.listRooms(first(q, limit))).data.map((r) => ({
          id: r.id,
          title: r.building ? `${r.name} (${r.building})` : r.name,
          subtitle: `${r.campusName} · ${r.capacity} places`,
          href: '/etablissement/salles',
        })),
    });
    const card = {
      category: 'admin',
      module: 'core',
      permission: 'dashboard.director.read',
      unit: 'count',
      kind: 'metric',
      filters: [],
      inReports: false,
      dashboard: { size: 'kpi' },
    } as const;
    const counts = perScope(() => this.sites.counts());
    this.registry.addIndicator({
      ...card,
      code: 'institution.campuses',
      label: 'Campus',
      description: 'Campus et départements de l’établissement.',
      href: '/etablissement/campus',
      compute: async (scope) => {
        const c = await counts(scope);
        return { kind: 'metric', value: c.campuses, hint: `${c.departments} département(s)` };
      },
    });
    this.registry.addIndicator({
      ...card,
      code: 'institution.rooms',
      label: 'Salles',
      description: 'Salles et capacité d’accueil.',
      href: '/etablissement/salles',
      compute: async (scope) => {
        const c = await counts(scope);
        return {
          kind: 'metric',
          value: c.rooms,
          hint: `${c.capacity.toLocaleString('fr-SN')} places au total`,
        };
      },
    });
  }
}
