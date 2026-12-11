import { Injectable, OnModuleInit } from '@nestjs/common';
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
    this.registry.addDashboard({
      permission: 'dashboard.director.read',
      kpis: async () => {
        const counts = await this.sites.counts();
        return [
          {
            key: 'campuses',
            label: 'Campus',
            value: counts.campuses,
            hint: `${counts.departments} département(s)`,
            href: '/etablissement/campus',
          },
          {
            key: 'rooms',
            label: 'Salles',
            value: counts.rooms,
            hint: `${counts.capacity.toLocaleString('fr-SN')} places au total`,
            href: '/etablissement/salles',
          },
        ];
      },
    });
  }
}
