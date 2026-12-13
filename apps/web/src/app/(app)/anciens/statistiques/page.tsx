import type { Metadata } from 'next';
import { AlumniTabs } from '@/components/alumni/common';
import { AlumniStats } from '@/components/alumni/stats';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Insertion des diplômés' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Anciens étudiants"
        description="Situation déclarée par les anciens, par formation et par promotion."
      />
      <AlumniTabs />
      <AlumniStats />
    </div>
  );
}
