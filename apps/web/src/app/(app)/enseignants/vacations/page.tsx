import type { Metadata } from 'next';
import { VacationsList } from '@/components/teachers/vacations';
import { TeachersTabs } from '@/components/teachers/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Vacations' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Vacations"
        description="États de vacation : heures payables × taux horaire, en FCFA."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Enseignants', href: '/enseignants' },
          { label: 'Vacations' },
        ]}
      />
      <TeachersTabs />
      <VacationsList />
    </div>
  );
}
