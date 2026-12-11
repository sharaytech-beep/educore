import type { Metadata } from 'next';
import { ExamSessionsList } from '@/components/grades/exams';
import { GradesTabs } from '@/components/grades/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Sessions d’examen' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notes"
        description="Sessions normales et de rattrapage : épreuves, salles, surveillants, candidats, émargement et convocations."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Notes', href: '/notes' },
          { label: 'Sessions d’examen' },
        ]}
      />
      <GradesTabs />
      <ExamSessionsList />
    </div>
  );
}
