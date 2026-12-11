import { Injectable, type OnModuleInit } from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { FinanceReportsService } from './finance-reports.service';
import { FinancePermissions as P } from './finance.permissions';
import { PaymentsService } from './payments.service';

/** Contributions du module 15 : indicateurs financiers du tableau de bord, recherche des reçus. */
@Injectable()
export class FinanceWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly reports: FinanceReportsService,
    private readonly payments: PaymentsService,
  ) {}

  onModuleInit(): void {
    this.registry.addDashboard({
      permission: P.reportRead,
      kpis: () => this.reports.kpis(),
    });
    this.registry.addSearch({
      label: 'Paiements',
      permission: P.paymentRead,
      search: async (q, limit) =>
        (await this.payments.list({ q, page: 1, pageSize: limit })).data.map((p) => ({
          id: p.id,
          title: `${p.reference} — ${formatFcfa(p.amount)}`,
          subtitle: `${p.studentName} · ${p.methodLabel} · ${p.paidOn.split('-').reverse().join('/')}`,
          href: `/finances/paiements/${p.id}`,
        })),
    });
  }
}
