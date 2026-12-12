import type { Metadata } from 'next';
import { AttendanceSheet } from '@/components/attendance/sheet';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Appel' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PortalTitle title="Appel" />
      <AttendanceSheet scheduleSessionId={id} />
    </>
  );
}
