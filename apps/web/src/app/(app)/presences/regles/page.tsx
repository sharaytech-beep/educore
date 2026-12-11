import type { Metadata } from 'next';
import { AttendanceRules } from '@/components/attendance/rules';
import { AttendanceTabs } from '@/components/attendance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Règles de présence' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Règles de présence"
        description="Délai de verrouillage de l’appel, tolérance du QR et seuils d’alerte par formation."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Présences', href: '/presences' },
          { label: 'Règles' },
        ]}
      />
      <AttendanceTabs />
      <AttendanceRules />
    </div>
  );
}
