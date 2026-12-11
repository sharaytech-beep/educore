import type { Metadata } from 'next';
import { JustificationsTable } from '@/components/attendance/justifications';
import { AttendanceTabs } from '@/components/attendance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Justificatifs d’absence' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Justificatifs d’absence"
        description="Déposés par les étudiants ou leurs tuteurs, examinés par la scolarité."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Présences', href: '/presences' },
          { label: 'Justificatifs' },
        ]}
      />
      <AttendanceTabs />
      <JustificationsTable />
    </div>
  );
}
