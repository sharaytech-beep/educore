import { Injectable, OnModuleInit } from '@nestjs/common';
import { STUDENT_STATUS_LABELS } from '@educore/validation';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { AcademicYearsService } from '../institution/academic-years.service';
import { StudentsPermissions as P } from './students.permissions';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

const DAY = 24 * 3600 * 1000;

/** Contributions du module 07 : recherche d'étudiants (nom, matricule) et effectifs au tableau de bord. */
@Injectable()
export class StudentsWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly students: StudentsService,
    private readonly repository: StudentsRepository,
    private readonly years: AcademicYearsService,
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
    this.registry.addDashboard({
      permission: P.read,
      kpis: async () => {
        const year = await this.years.resolveActive();
        const counts = await this.repository.countsByStatus();
        const count = (status: string) => counts.find((c) => c.status === status)?._count._all ?? 0;
        const [enrolled, recent] = year
          ? await Promise.all([
              this.repository.countActiveEnrollments(year.id),
              this.repository.countNewEnrollments(year.id, new Date(Date.now() - 30 * DAY)),
            ])
          : [0, 0];
        return [
          {
            key: 'students-enrolled',
            label: 'Étudiants inscrits',
            value: enrolled,
            hint: year ? `Année ${year.name}` : 'Aucune année académique',
            href: '/etudiants',
          },
          {
            key: 'students-new',
            label: 'Nouvelles inscriptions (30 j)',
            value: recent,
            hint: `${count('pending')} dossier(s) en attente d’inscription`,
            href: '/etudiants?statut=pending',
          },
        ];
      },
    });
  }
}
