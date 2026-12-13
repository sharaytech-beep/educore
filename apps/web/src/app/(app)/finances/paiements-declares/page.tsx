import type { Metadata } from 'next';
import { DeclarationsQueue } from '@/components/finance/declarations';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Paiements déclarés' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Paiements Mobile Money déclarés par les étudiants avec la capture d’écran du transfert : à vérifier sur le compte marchand avant validation."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Paiements déclarés' }]}
      />
      <FinanceTabs />
      <DeclarationsQueue />
    </div>
  );
}
