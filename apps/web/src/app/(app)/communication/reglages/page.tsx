import type { Metadata } from 'next';
import { CommunicationSettings } from '@/components/communication/settings';
import { CommunicationTabs } from '@/components/communication/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Réglages de communication' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Communication"
        description="Signature et logo des e-mails, état des canaux d’envoi."
        breadcrumbs={[{ label: 'Communication', href: '/communication' }, { label: 'Réglages' }]}
      />
      <CommunicationTabs />
      <CommunicationSettings />
    </div>
  );
}
