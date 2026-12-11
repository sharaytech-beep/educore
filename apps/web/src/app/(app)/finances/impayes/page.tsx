import type { Metadata } from 'next';
import { DebtsPage } from '@/components/finance/debts';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Impayés' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Soldes dus, retards, relances manuelles et automatiques."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Impayés' }]}
      />
      <FinanceTabs />
      <DebtsPage />
    </div>
  );
}
