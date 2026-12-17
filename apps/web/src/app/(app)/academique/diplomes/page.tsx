import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AcademicStructure } from '@/components/academics/structure';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Diplômes et niveaux' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Diplômes et niveaux"
        description="Réglages détaillés : découpage des diplômes, niveaux, spécialités, habilitations."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Filières et classes', href: '/academique' },
          { label: 'Diplômes et niveaux' },
        ]}
      />
      <Suspense>
        <AcademicStructure />
      </Suspense>
    </div>
  );
}
