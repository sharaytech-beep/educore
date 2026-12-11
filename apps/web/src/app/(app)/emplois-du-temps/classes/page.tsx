import type { Metadata } from 'next';
import { SchedulesTable } from '@/components/schedules/lists';
import { SchedulesTabs } from '@/components/schedules/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Emplois du temps par classe' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Emplois du temps par classe"
        description="Un emploi du temps par classe et par année (ou semestre), rempli de séries de cours hebdomadaires."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Emplois du temps', href: '/emplois-du-temps' },
          { label: 'Par classe' },
        ]}
      />
      <SchedulesTabs />
      <SchedulesTable />
    </div>
  );
}
