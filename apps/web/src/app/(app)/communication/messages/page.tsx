import type { Metadata } from 'next';
import { MessagesView } from '@/components/communication/messages';
import { CommunicationTabs } from '@/components/communication/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Messages' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Communication"
        description="Messagerie entre l’administration, les enseignants, les étudiants et les familles."
        breadcrumbs={[{ label: 'Communication', href: '/communication' }, { label: 'Messages' }]}
      />
      <CommunicationTabs />
      <MessagesView />
    </div>
  );
}
