import { Injectable, OnModuleInit } from '@nestjs/common';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { UsersService } from './users.service';

/** Contributions du module 03 : recherche des utilisateurs, indicateur du tableau de bord. */
@Injectable()
export class UsersWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly users: UsersService,
  ) {}

  onModuleInit(): void {
    this.registry.addSearch({
      label: 'Utilisateurs',
      permission: 'users.user.read',
      search: async (q, limit) =>
        (await this.users.list({ q, page: 1, pageSize: limit })).data.map((u) => ({
          id: u.id,
          title: `${u.firstName} ${u.lastName}`,
          subtitle: [u.email, ...u.roles.map((r) => r.roleName)].join(' · '),
          href: `/utilisateurs/${u.id}`,
        })),
    });
    this.registry.addIndicator({
      code: 'users.active',
      label: 'Utilisateurs actifs',
      description: 'Comptes actifs de l’établissement.',
      category: 'admin',
      module: 'core',
      permission: 'dashboard.director.read',
      unit: 'count',
      kind: 'metric',
      filters: [],
      inReports: false,
      dashboard: { size: 'kpi' },
      href: '/utilisateurs',
      compute: async () => {
        const [active, total] = await Promise.all([
          this.users.list({ status: 'active', page: 1, pageSize: 1 }),
          this.users.list({ page: 1, pageSize: 1 }),
        ]);
        return {
          kind: 'metric',
          value: active.meta.total,
          hint: `${total.meta.total} compte(s) au total`,
        };
      },
    });
  }
}
