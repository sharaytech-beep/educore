import type { Metadata } from 'next';
import { GradesTabs } from '@/components/grades/shared';
import { UnitResponsibles } from '@/components/grades/unit-responsibles';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Responsables d’UE' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Responsables d’UE"
        description="Enseignant chargé de l’examen et du rattrapage de chaque UE, par classe."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Notes', href: '/notes' },
          { label: 'Responsables d’UE' },
        ]}
      />
      <GradesTabs />
      <UnitResponsibles />
    </div>
  );
}
