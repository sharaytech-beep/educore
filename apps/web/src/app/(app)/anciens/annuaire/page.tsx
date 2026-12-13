import type { Metadata } from 'next';
import { AlumniTabs } from '@/components/alumni/common';
import { StaffAlumniDirectory } from '@/components/alumni/directory';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Annuaire des anciens' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Anciens étudiants"
        description="Les anciens qui ont accepté de figurer dans l’annuaire."
      />
      <AlumniTabs />
      <StaffAlumniDirectory />
    </div>
  );
}
