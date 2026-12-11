import type { Metadata } from 'next';
import { TemplateEditor } from '@/components/documents/templates';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Modèle de document' };

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Modèle de document"
        description="Le texte entre {{ }} est remplacé par les données de chaque document."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Documents', href: '/documents' },
          { label: 'Modèles', href: '/documents/modeles' },
          { label: 'Personnalisation' },
        ]}
      />
      <TemplateEditor templateKey={decodeURIComponent(key)} />
    </div>
  );
}
