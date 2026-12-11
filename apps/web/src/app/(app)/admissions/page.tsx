import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ApplicationsList } from '@/components/admissions/applications';
import { AdmissionsTabs } from '@/components/admissions/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Candidatures' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Admissions"
        description="Dossiers de candidature déposés en ligne : instruction, évaluation, décision et inscription."
        breadcrumbs={[{ label: 'Scolarité' }, { label: 'Admissions' }]}
      />
      <AdmissionsTabs />
      <Suspense>
        <ApplicationsList />
      </Suspense>
    </div>
  );
}
