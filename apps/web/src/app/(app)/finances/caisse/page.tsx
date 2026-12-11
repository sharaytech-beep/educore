import type { Metadata } from 'next';
import { CashDesk } from '@/components/finance/cash';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Caisse' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Ouverture, encaissements en espèces, dépenses, clôture et journal de caisse."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Caisse' }]}
      />
      <FinanceTabs />
      <CashDesk />
    </div>
  );
}
