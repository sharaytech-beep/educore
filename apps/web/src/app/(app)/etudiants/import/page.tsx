import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StudentsImport } from '@/components/students/import';
import { StudentsTabs } from '@/components/students/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Import d’étudiants' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Étudiants"
        description="Import d’une liste depuis le modèle Excel, avec vérification ligne par ligne."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Étudiants', href: '/etudiants' },
          { label: 'Import' },
        ]}
      />
      <StudentsTabs />
      <Suspense>
        <StudentsImport />
      </Suspense>
    </div>
  );
}
