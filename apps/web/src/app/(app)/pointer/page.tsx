import type { Metadata } from 'next';
import { ScanAttendance } from '@/components/attendance/scan';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Pointer ma présence' };

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Pointer ma présence"
        breadcrumbs={[{ label: 'Présences', href: '/presences' }, { label: 'Pointer' }]}
      />
      <ScanAttendance initialToken={t ?? null} />
    </div>
  );
}
