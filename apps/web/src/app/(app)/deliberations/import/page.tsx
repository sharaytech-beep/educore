import type { Metadata } from 'next';
import { HistoryImport } from '@/components/deliberations/history-import';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Importer une promotion' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Importer une promotion"
        description="Notes d’une promotion passée, depuis le classeur Excel de l’école : EDUCORE lit le fichier, recalcule les résultats et les compare."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Délibérations', href: '/deliberations' },
          { label: 'Importer une promotion' },
        ]}
      />
      <HistoryImport />
    </div>
  );
}
