import type { Metadata } from 'next';
import { RefundsList } from '@/components/finance/refunds';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Remboursements' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Remboursements de trop-perçus : demande, validation par un second responsable, versement."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Remboursements' }]}
      />
      <FinanceTabs />
      <RefundsList />
    </div>
  );
}
