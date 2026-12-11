import { Injectable, OnModuleInit } from '@nestjs/common';
import { APPLICATION_STATUS_LABELS } from '@educore/validation';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { AdmissionsPermissions as P } from './admissions.permissions';
import { AdmissionsRepository } from './admissions.repository';
import { ApplicationsService } from './applications.service';

/** Contributions du module 06 : recherche de candidatures et indicateurs du tableau de bord. */
@Injectable()
export class AdmissionsWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly applications: ApplicationsService,
    private readonly repository: AdmissionsRepository,
  ) {}

  onModuleInit(): void {
    this.registry.addSearch({
      label: 'Candidatures',
      permission: P.read,
      search: async (q, limit) =>
        (await this.applications.list({ q, page: 1, pageSize: limit })).data.map((a) => ({
          id: a.id,
          title: `${a.firstName} ${a.lastName}`,
          subtitle: [a.number, a.programName, APPLICATION_STATUS_LABELS[a.status]]
            .filter(Boolean)
            .join(' · '),
          href: `/admissions/candidatures/${a.id}`,
        })),
    });
    this.registry.addDashboard({
      permission: P.read,
      kpis: async () => {
        const k = await this.repository.kpis();
        return [
          {
            key: 'applications-to-review',
            label: 'Dossiers à étudier',
            value: k.submitted,
            hint: `${k.open} campagne(s) publiée(s)`,
            href: '/admissions',
          },
          {
            key: 'decisions-pending',
            label: 'Décisions à valider',
            value: k.toDecide,
            hint: `${k.accepted} admis à inscrire`,
            href: '/admissions?statut=under_review',
          },
        ];
      },
    });
  }
}
