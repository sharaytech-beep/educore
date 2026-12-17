import type { Metadata } from 'next';
import { ClaimsTable } from '@/components/grades/claims';
import { GradesTabs } from '@/components/grades/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Réclamations sur les notes' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notes"
        description="Les étudiants réclament sur une note validée ; l’enseignant répond, la direction approuve la note corrigée."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Notes', href: '/notes' },
          { label: 'Réclamations' },
        ]}
      />
      <GradesTabs />
      <ClaimsTable />
    </div>
  );
}
