import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StudentsList } from '@/components/students/list';
import { StudentsTabs } from '@/components/students/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Étudiants' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Étudiants"
        description="Dossiers, matricules et inscriptions de l’année. Les admis en ligne arrivent ici automatiquement."
        breadcrumbs={[{ label: 'Scolarité' }, { label: 'Étudiants' }]}
      />
      <StudentsTabs />
      <Suspense>
        <StudentsList />
      </Suspense>
    </div>
  );
}
