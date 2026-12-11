import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ClassesList } from '@/components/academics/classes';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Classes' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes"
        description="Groupes d’étudiants par année, formation et niveau."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Structure académique', href: '/academique' },
          { label: 'Classes' },
        ]}
      />
      <Suspense>
        <ClassesList />
      </Suspense>
    </div>
  );
}
