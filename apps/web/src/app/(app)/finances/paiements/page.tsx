import type { Metadata } from 'next';
import { PaymentsList } from '@/components/finance/payments';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Paiements' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Paiements reçus au guichet et en ligne, reçus, trop-perçus et annulations."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Paiements' }]}
      />
      <FinanceTabs />
      <PaymentsList />
    </div>
  );
}
