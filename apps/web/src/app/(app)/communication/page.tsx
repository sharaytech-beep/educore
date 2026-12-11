import type { Metadata } from 'next';
import { AnnouncementsView } from '@/components/communication/announcements';
import { CommunicationTabs } from '@/components/communication/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Annonces' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Communication"
        description="Annonces de l’établissement, d’un campus, d’une formation ou d’une classe."
        breadcrumbs={[{ label: 'Communication', href: '/communication' }, { label: 'Annonces' }]}
      />
      <CommunicationTabs />
      <AnnouncementsView />
    </div>
  );
}
