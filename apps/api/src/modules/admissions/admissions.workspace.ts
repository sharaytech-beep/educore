import { Injectable, OnModuleInit } from '@nestjs/common';
import { APPLICATION_STATUS_LABELS } from '@educore/validation';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { AdmissionsPermissions as P } from './admissions.permissions';
import { ApplicationsService } from './applications.service';

/** Contributions du module 06 : recherche de candidatures (indicateurs : admissions.indicators.ts). */
@Injectable()
export class AdmissionsWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly applications: ApplicationsService,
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
  }
}
