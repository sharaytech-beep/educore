import type { Metadata } from 'next';
import { GradesHome } from '@/components/grades/home';
import { GradesTabs } from '@/components/grades/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Notes' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notes"
        description="Évaluations, saisie des notes, validation, corrections et moyennes calculées selon la règle de la formation."
        breadcrumbs={[{ label: 'Pédagogie' }, { label: 'Notes' }]}
      />
      <GradesTabs />
      <GradesHome />
    </div>
  );
}
