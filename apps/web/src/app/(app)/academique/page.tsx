import type { Metadata } from 'next';
import { ProgramsHub } from '@/components/academics/programs-hub';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Filières et classes' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Filières et classes"
        description="Toutes les filières, leurs classes et leurs étudiants. Cliquez sur un nom pour le changer."
        breadcrumbs={[{ label: 'Scolarité' }, { label: 'Filières et classes' }]}
      />
      <ProgramsHub />
    </div>
  );
}
