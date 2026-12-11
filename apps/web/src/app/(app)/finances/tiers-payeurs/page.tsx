import type { Metadata } from 'next';
import { ThirdPartiesList } from '@/components/finance/setup';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Tiers payeurs' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Entreprises et organismes qui prennent en charge les frais d’étudiants."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Tiers payeurs' }]}
      />
      <FinanceTabs />
      <ThirdPartiesList />
    </div>
  );
}
