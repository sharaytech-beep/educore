import type { Metadata } from 'next';
import { RoomBookingsTable } from '@/components/schedules/lists';
import { SchedulesTabs } from '@/components/schedules/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Réservations de salles' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Réservations de salles"
        description="Examens, réunions, événements : une salle réservée n’accepte plus de cours sur le créneau."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Emplois du temps', href: '/emplois-du-temps' },
          { label: 'Réservations' },
        ]}
      />
      <SchedulesTabs />
      <RoomBookingsTable />
    </div>
  );
}
