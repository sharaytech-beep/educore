import { Injectable, type OnModuleInit } from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { FinancePermissions as P } from './finance.permissions';
import { PaymentsService } from './payments.service';

/** Contributions du module 15 : recherche des reçus (indicateurs : finance.indicators.ts). */
@Injectable()
export class FinanceWorkspace implements OnModuleInit {
  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly payments: PaymentsService,
  ) {}

  onModuleInit(): void {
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
