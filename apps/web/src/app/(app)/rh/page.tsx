import type { Metadata } from 'next';
import { EmployeesList } from '@/components/hr/employees-list';
import { HrTabs } from '@/components/hr/common';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Ressources humaines' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Ressources humaines"
        description="Personnel administratif et enseignant : fiches, contrats, congés, absences et dossier."
      />
      <HrTabs />
      <EmployeesList />
    </div>
  );
}
