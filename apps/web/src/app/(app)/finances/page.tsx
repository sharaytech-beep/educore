import type { Metadata } from 'next';
import { InvoicesList } from '@/components/finance/invoices';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Factures' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Factures et avoirs : facturation automatique à l’inscription, factures manuelles, échéances et retards."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Factures' }]}
      />
      <FinanceTabs />
      <InvoicesList />
    </div>
  );
}
