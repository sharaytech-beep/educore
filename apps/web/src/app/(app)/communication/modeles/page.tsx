import type { Metadata } from 'next';
import { TemplatesEditor } from '@/components/communication/templates';
import { CommunicationTabs } from '@/components/communication/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Modèles de messages' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Communication"
        description="Texte des notifications, e-mails, SMS et messages WhatsApp envoyés à chaque événement."
        breadcrumbs={[
          { label: 'Communication', href: '/communication' },
          { label: 'Modèles de messages' },
        ]}
      />
      <CommunicationTabs />
      <TemplatesEditor />
    </div>
  );
}
