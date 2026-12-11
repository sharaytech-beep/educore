import type { Metadata } from 'next';
import { AnnouncementDetail } from '@/components/communication/announcements';
import { CommunicationTabs } from '@/components/communication/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Annonce' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Communication"
        breadcrumbs={[{ label: 'Communication', href: '/communication' }, { label: 'Annonce' }]}
      />
      <CommunicationTabs />
      <AnnouncementDetail id={id} />
    </div>
  );
}
