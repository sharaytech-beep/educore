import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CampaignsList } from '@/components/admissions/campaigns';
import { AdmissionsTabs } from '@/components/admissions/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Campagnes d’admission' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Campagnes d’admission"
        description="Périodes de candidature, formations ouvertes, frais et grille d’évaluation."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Admissions', href: '/admissions' },
          { label: 'Campagnes' },
        ]}
      />
      <AdmissionsTabs />
      <Suspense>
        <CampaignsList />
      </Suspense>
    </div>
  );
}
