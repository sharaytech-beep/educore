import type { Metadata } from 'next';
import { DiscountsList } from '@/components/finance/discounts';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Remises et bourses' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Bourses, réductions, exonérations et prises en charge : demandes à valider et historique."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Remises et bourses' }]}
      />
      <FinanceTabs />
      <DiscountsList />
    </div>
  );
}
