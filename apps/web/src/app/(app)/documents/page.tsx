import type { Metadata } from 'next';
import { DocumentsRegistry } from '@/components/documents/registry';
import { DocumentsTabs } from '@/components/documents/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Documents' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description="Documents officiels émis : numéro unique, empreinte et QR de vérification publique."
        breadcrumbs={[{ label: 'Scolarité' }, { label: 'Documents' }]}
      />
      <DocumentsTabs />
      <DocumentsRegistry />
    </div>
  );
}
