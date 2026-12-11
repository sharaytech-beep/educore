import type { Metadata } from 'next';
import { MessagesView } from '@/components/communication/messages';
import { CommunicationTabs } from '@/components/communication/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Messages' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Communication"
        description="Messagerie entre l’administration, les enseignants, les étudiants et les familles."
        breadcrumbs={[
          { label: 'Communication', href: '/communication' },
          { label: 'Messages', href: '/communication/messages' },
          { label: 'Conversation' },
        ]}
      />
      <CommunicationTabs />
      <MessagesView conversationId={id} />
    </div>
  );
}
