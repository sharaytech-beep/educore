import type { Metadata } from 'next';
import { AssignmentsTable } from '@/components/teachers/assignments';
import { TeachersTabs } from '@/components/teachers/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Affectations' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Affectations"
        description="Qui enseigne quoi, dans quelle classe : volume prévu, heures faites et restantes."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Enseignants', href: '/enseignants' },
          { label: 'Affectations' },
        ]}
      />
      <TeachersTabs />
      <AssignmentsTable />
    </div>
  );
}
