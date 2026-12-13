import type { Metadata } from 'next';
import { CommunicationTabs } from '@/components/communication/shared';
import { SiteBannerManager } from '@/components/communication/site-banner';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Bandeau du site' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Communication"
        description="Annonces du bandeau qui défile en haut du site public de l’établissement."
        breadcrumbs={[
          { label: 'Communication', href: '/communication' },
          { label: 'Bandeau du site' },
        ]}
      />
      <CommunicationTabs />
      <SiteBannerManager />
    </div>
  );
}
