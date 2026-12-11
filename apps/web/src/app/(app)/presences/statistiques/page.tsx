import type { Metadata } from 'next';
import { AttendanceStats } from '@/components/attendance/stats';
import { AttendanceTabs } from '@/components/attendance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Statistiques de présence' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Statistiques de présence"
        description="Présences, absences et retards des séances appelées, par classe, matière ou étudiant."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Présences', href: '/presences' },
          { label: 'Statistiques' },
        ]}
      />
      <AttendanceTabs />
      <AttendanceStats />
    </div>
  );
}
