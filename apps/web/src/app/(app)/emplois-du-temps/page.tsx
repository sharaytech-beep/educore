import type { Metadata } from 'next';
import { ScheduleCalendar } from '@/components/schedules/calendar';
import { SchedulesTabs } from '@/components/schedules/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Emplois du temps' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Emplois du temps"
        description="Séances de cours par classe, enseignant et salle. Les conflits sont contrôlés par le serveur."
        breadcrumbs={[{ label: 'Pédagogie' }, { label: 'Emplois du temps' }]}
      />
      <SchedulesTabs />
      <ScheduleCalendar />
    </div>
  );
}
