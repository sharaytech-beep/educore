import type { Metadata } from 'next';
import { ApplicationDetailView } from '@/components/admissions/application-detail';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Dossier de candidature' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Dossier de candidature"
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Admissions', href: '/admissions' },
          { label: 'Dossier' },
        ]}
      />
      <ApplicationDetailView id={id} />
    </div>
  );
}
