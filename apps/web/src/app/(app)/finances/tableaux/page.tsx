import type { Metadata } from 'next';
import { FinanceReports } from '@/components/finance/reports';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Tableaux financiers' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Encaissements, recouvrement et impayés de la période, par mode de paiement et par filière."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Tableaux financiers' }]}
      />
      <FinanceTabs />
      <FinanceReports />
    </div>
  );
}
