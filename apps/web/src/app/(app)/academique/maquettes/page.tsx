import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CurriculaList } from '@/components/academics/curricula';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Maquettes pédagogiques' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Maquettes pédagogiques"
        description="Programme de chaque formation pour une année : unités d’enseignement, matières, coefficients et crédits."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Structure académique', href: '/academique' },
          { label: 'Maquettes' },
        ]}
      />
      <Suspense>
        <CurriculaList />
      </Suspense>
    </div>
  );
}
