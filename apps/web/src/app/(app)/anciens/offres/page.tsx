import type { Metadata } from 'next';
import { AlumniTabs } from '@/components/alumni/common';
import { AlumniOffers } from '@/components/alumni/offers';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Offres aux anciens' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Anciens étudiants"
        description="Offres d’emploi et de stage publiées pour les anciens étudiants."
      />
      <AlumniTabs />
      <AlumniOffers />
    </div>
  );
}
