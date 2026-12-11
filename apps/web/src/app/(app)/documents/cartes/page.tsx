import type { Metadata } from 'next';
import { CardsBatch } from '@/components/documents/cards';
import { DocumentsTabs } from '@/components/documents/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Cartes d’étudiant' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartes d’étudiant"
        description="Planches imprimables des cartes d’une classe, chacune vérifiable par QR code."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Documents', href: '/documents' },
          { label: 'Cartes' },
        ]}
      />
      <DocumentsTabs />
      <CardsBatch />
    </div>
  );
}
