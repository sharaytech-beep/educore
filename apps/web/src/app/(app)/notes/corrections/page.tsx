import type { Metadata } from 'next';
import { CorrectionsTable } from '@/components/grades/corrections';
import { GradesTabs } from '@/components/grades/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Corrections de notes' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notes"
        description="Une note validée est verrouillée : sa correction est demandée, motivée, puis approuvée ou refusée."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Notes', href: '/notes' },
          { label: 'Corrections' },
        ]}
      />
      <GradesTabs />
      <CorrectionsTable />
    </div>
  );
}
