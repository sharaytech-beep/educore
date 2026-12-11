import type { Metadata } from 'next';
import { AttendanceSheet } from '@/components/attendance/sheet';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Appel' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Appel"
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Présences', href: '/presences' },
          { label: 'Appel' },
        ]}
      />
      <AttendanceSheet scheduleSessionId={id} />
    </div>
  );
}
