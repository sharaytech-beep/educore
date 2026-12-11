import type { Metadata } from 'next';
import { RequiredDocuments } from '@/components/admissions/required-documents';
import { AdmissionsTabs } from '@/components/admissions/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Pièces exigées' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Pièces exigées"
        description="Justificatifs demandés aux candidats, pour toutes les formations ou pour une formation."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Admissions', href: '/admissions' },
          { label: 'Pièces exigées' },
        ]}
      />
      <AdmissionsTabs />
      <RequiredDocuments />
    </div>
  );
}
