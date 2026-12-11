import type { Metadata } from 'next';
import { AttendanceHome } from '@/components/attendance/home';
import { AttendanceTabs } from '@/components/attendance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Présences' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Présences"
        description="Appel des séances de l’emploi du temps, pointage par QR, justificatifs et alertes."
        breadcrumbs={[{ label: 'Pédagogie' }, { label: 'Présences' }]}
      />
      <AttendanceTabs />
      <AttendanceHome />
    </div>
  );
}
