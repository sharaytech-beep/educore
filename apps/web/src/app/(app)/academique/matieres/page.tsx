import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SubjectsCatalog } from '@/components/academics/subjects';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Matières' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Matières"
        description="Catalogue des matières enseignées et de leurs valeurs par défaut."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Structure académique', href: '/academique' },
          { label: 'Matières' },
        ]}
      />
      <Suspense>
        <SubjectsCatalog />
      </Suspense>
    </div>
  );
}
