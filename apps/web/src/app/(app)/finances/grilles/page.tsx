import type { Metadata } from 'next';
import { StructuresList } from '@/components/finance/structures';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Grilles tarifaires' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Frais par formation, niveau, catégorie d’étudiant et type d’inscription, avec leurs plans d’échéances."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Grilles tarifaires' }]}
      />
      <FinanceTabs />
      <StructuresList />
    </div>
  );
}
