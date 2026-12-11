import type { Metadata } from 'next';
import { CourseDay } from '@/components/attendance/courses';
import { AttendanceTabs } from '@/components/attendance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Surveillance des présences' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Surveillance des présences"
        description="Séances du jour de toutes les classes : saisie de surveillance et corrections tracées."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Présences', href: '/presences' },
          { label: 'Surveillance' },
        ]}
      />
      <AttendanceTabs />
      <CourseDay mode="supervisor" />
    </div>
  );
}
