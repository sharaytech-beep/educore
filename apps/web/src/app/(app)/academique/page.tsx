import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AcademicStructure } from '@/components/academics/structure';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Structure académique' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Structure académique"
        description="Diplômes, formations, niveaux et spécialités de l’établissement."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Structure académique', href: '/academique' },
          { label: 'Diplômes et formations' },
        ]}
      />
      <Suspense>
        <AcademicStructure />
      </Suspense>
    </div>
  );
}
