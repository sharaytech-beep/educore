import { Injectable } from '@nestjs/common';
import { auditActionLabel, type DashboardSummary } from '@educore/validation';
import { currentInstitutionId } from '../../core/common';
import { requireContext } from '../../core/context/request-context';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { AcademicYearsService } from '../institution/academic-years.service';
import { DashboardRepository } from './dashboard.repository';

/**
 * Tableau de bord du directeur (PRD §5), version 1 : l'année de travail, puis les indicateurs déclarés par les
 * modules dans le registre, selon les permissions de l'utilisateur. Aucune valeur codée en dur : une carte
 * n'apparaît que lorsque le module qui la fournit existe et est activé.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly years: AcademicYearsService,
    private readonly repository: DashboardRepository,
  ) {}

  async summary(): Promise<DashboardSummary> {
    const ctx = requireContext();
    const providers = this.registry.dashboard.filter((p) => ctx.permissions?.has(p.permission));
    const [year, kpis, breakdowns, recent] = await Promise.all([
      this.years.activeWithPeriods(),
      Promise.all(providers.map((p) => p.kpis?.() ?? Promise.resolve([]))),
      Promise.all(providers.map((p) => p.breakdowns?.() ?? Promise.resolve([]))),
      ctx.permissions?.has('audit.log.read')
        ? this.repository.recentAudit(currentInstitutionId(), 8)
        : Promise.resolve([]),
    ]);
    return {
      academicYear: year,
      kpis: kpis.flat(),
      breakdowns: breakdowns.flat().filter((b) => b.rows.length > 0),
      recentActivity: recent.map((r) => ({
        id: r.id,
        action: r.action,
        label: auditActionLabel(r.action),
        actor: r.actor,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }
}
