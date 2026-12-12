import { Injectable, OnModuleInit } from '@nestjs/common';
import { STUDENT_STATUS_LABELS } from '@educore/validation';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { StudentsPermissions as P } from './students.permissions';
import { StudentsService } from './students.service';

/** Contributions du module 07 : recherche d'étudiants (nom, matricule) (effectifs : students.indicators.ts). */
@Injectable()
export class StudentsWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly students: StudentsService,
  ) {}

  onModuleInit(): void {
    this.registry.addSearch({
      label: 'Étudiants',
      permission: P.read,
      search: async (q, limit) =>
        (await this.students.list({ q, page: 1, pageSize: limit })).data.map((s) => ({
          id: s.id,
          title: `${s.lastName.toUpperCase()} ${s.firstName}`,
          subtitle: [s.matricule, s.enrollment?.programName, STUDENT_STATUS_LABELS[s.status]]
            .filter(Boolean)
            .join(' · '),
          href: `/etudiants/${s.id}`,
        })),
    });
  }
}
