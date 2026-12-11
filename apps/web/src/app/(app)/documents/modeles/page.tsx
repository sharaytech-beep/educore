import type { Metadata } from 'next';
import { DocumentsTabs } from '@/components/documents/shared';
import { TemplatesList } from '@/components/documents/templates';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Modèles de documents' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Modèles de documents"
        description="Adaptez le texte et la mise en forme des documents délivrés par l’établissement."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Documents', href: '/documents' },
          { label: 'Modèles' },
        ]}
      />
      <DocumentsTabs />
      <TemplatesList />
    </div>
  );
}
