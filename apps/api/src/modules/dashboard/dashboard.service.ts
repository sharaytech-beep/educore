import { HttpStatus, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  auditActionLabel,
  type DashboardDto,
  type DashboardLayoutInput,
} from '@educore/validation';
import { currentUserId } from '../../core/common';
import { requireContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { AcademicYearsService } from '../institution/academic-years.service';
import { ReportingService } from '../reporting/reporting.service';
import { layoutWidgets } from '../reporting/reporting.rules';
import { DashboardRepository } from './dashboard.repository';

const REPORT_PERMISSIONS = [
  'reporting.admin.read',
  'reporting.academic.read',
  'reporting.finance.read',
] as const;

/**
 * Tableau de bord principal (PRD §5, module 18) : cartes choisies et ordonnées par l'utilisateur parmi les
 * indicateurs qu'il a le droit de voir ; sinon la sélection par défaut de son rôle. Aucune valeur codée en dur.
 */
@Injectable()
export class DashboardService implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly reporting: ReportingService,
    private readonly years: AcademicYearsService,
    private readonly repository: DashboardRepository,
  ) {}

  onModuleInit(): void {
    this.registry.addIndicator({
      code: 'activity.audit',
      label: 'Dernières opérations administratives',
      description: 'Dernières entrées du journal d’audit de l’établissement.',
      category: 'admin',
      module: 'core',
      permission: 'audit.log.read',
      unit: 'count',
      kind: 'list',
      filters: [],
      inReports: false,
      dashboard: { size: 'wide', defaultRank: 23 },
      href: '/journal-audit',
      compute: async () => ({
        kind: 'list',
        items: (await this.repository.recentAudit(8)).map((r) => ({
          id: r.id,
          title: auditActionLabel(r.action),
          subtitle: r.actor ?? 'Système',
          at: r.createdAt.toISOString(),
          href: null,
        })),
      }),
    });
  }

  private available() {
    return this.reporting
      .visible()
      .filter((i) => i.dashboard)
      .map((i) => ({ indicator: i, code: i.code, defaultRank: i.dashboard!.defaultRank }));
  }

  async get(refresh = false): Promise<DashboardDto> {
    const ctx = requireContext();
    const available = this.available();
    const saved = await this.repository.layout(currentUserId()!);
    const { codes, customized } = layoutWidgets(saved, available);
    const byCode = new Map(available.map((a) => [a.code, a.indicator]));
    const chosen = codes.map((c) => byCode.get(c)!);
    const [year, resolved] = await Promise.all([
      this.years.activeWithPeriods(),
      this.reporting.resolve({}),
    ]);
    const values = await this.reporting.evaluate(chosen, resolved, {}, { refresh, previous: true });
    return {
      academicYear: year,
      widgets: values.map((v, k) => ({
        ...v,
        size: chosen[k]!.dashboard!.size,
        category: chosen[k]!.category,
      })),
      available: [...available]
        .sort((a, b) => (a.defaultRank ?? 1000) - (b.defaultRank ?? 1000))
        .map(({ indicator: i }) => ({
          code: i.code,
          label: i.label,
          description: i.description,
          category: i.category,
          size: i.dashboard!.size,
        })),
      customized,
      canOpenReports: REPORT_PERMISSIONS.some((p) => ctx.permissions?.has(p)),
    };
  }

  async saveLayout(input: DashboardLayoutInput): Promise<DashboardDto> {
    const allowed = new Set(this.available().map((a) => a.code));
    const unknown = input.widgets.filter((c) => !allowed.has(c));
    if (unknown.length > 0) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'Certaines cartes ne sont pas disponibles pour vous.',
        unknown.map((code) => ({ path: 'widgets', message: `Carte inconnue : ${code}` })),
      );
    }
    await this.repository.saveLayout(currentUserId()!, input.widgets);
    return this.get();
  }

  async resetLayout(): Promise<DashboardDto> {
    await this.repository.resetLayout(currentUserId()!);
    return this.get();
  }
}
