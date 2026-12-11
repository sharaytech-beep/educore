import type { Metadata } from 'next';
import { DocumentRequests } from '@/components/documents/requests';
import { DocumentsTabs } from '@/components/documents/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Demandes de documents' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Demandes de documents"
        description="Demandes des étudiants et de la scolarité : la validation génère le document."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Documents', href: '/documents' },
          { label: 'Demandes' },
        ]}
      />
      <DocumentsTabs />
      <DocumentRequests />
    </div>
  );
}
