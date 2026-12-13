import type { Metadata } from 'next';
import { AlumniTabs } from '@/components/alumni/common';
import { AlumniOverview } from '@/components/alumni/overview';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Anciens étudiants' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Anciens étudiants"
        description="Diplômés, offres d’emploi et de stage, annuaire et insertion professionnelle."
      />
      <AlumniTabs />
      <AlumniOverview />
    </div>
  );
}
