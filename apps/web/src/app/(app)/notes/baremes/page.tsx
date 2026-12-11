import type { Metadata } from 'next';
import { ScalesManager } from '@/components/grades/scales';
import { GradesTabs } from '@/components/grades/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Barèmes' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notes"
        description="Barèmes de l’établissement : sur 10, 20 ou 100, pourcentage, ou niveaux (A, B, C, acquis…)."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Notes', href: '/notes' },
          { label: 'Barèmes' },
        ]}
      />
      <GradesTabs />
      <ScalesManager />
    </div>
  );
}
