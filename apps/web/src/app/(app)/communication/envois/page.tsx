import type { Metadata } from 'next';
import { DeliveriesLog } from '@/components/communication/deliveries';
import { CommunicationTabs } from '@/components/communication/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Journal des envois' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Communication"
        description="Suivi des e-mails, SMS et messages WhatsApp : statut, tentatives et erreurs."
        breadcrumbs={[
          { label: 'Communication', href: '/communication' },
          { label: 'Journal des envois' },
        ]}
      />
      <CommunicationTabs />
      <DeliveriesLog />
    </div>
  );
}
