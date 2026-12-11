import type { Metadata } from 'next';
import { HoursTable } from '@/components/teachers/hours';
import { TeachersTabs } from '@/components/teachers/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Heures d’enseignement' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Heures d’enseignement"
        description="Heures faites déclarées, validées par la direction des études."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Enseignants', href: '/enseignants' },
          { label: 'Heures' },
        ]}
      />
      <TeachersTabs />
      <HoursTable />
    </div>
  );
}
