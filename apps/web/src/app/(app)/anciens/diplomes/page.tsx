import type { Metadata } from 'next';
import { AlumniTabs } from '@/components/alumni/common';
import { AlumniRecords } from '@/components/alumni/records';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Diplômés' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Anciens étudiants"
        description="Registre des diplômés de l’établissement, y compris les promotions importées."
      />
      <AlumniTabs />
      <AlumniRecords />
    </div>
  );
}
