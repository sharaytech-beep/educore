import type { Metadata } from 'next';
import { CampaignDetailView } from '@/components/admissions/campaigns';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Campagne d’admission' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Campagne d’admission"
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Admissions', href: '/admissions' },
          { label: 'Campagnes', href: '/admissions/campagnes' },
          { label: 'Détail' },
        ]}
      />
      <CampaignDetailView id={id} />
    </div>
  );
}
