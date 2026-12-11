import type { Metadata } from 'next';
import { FinanceSettingsForm } from '@/components/finance/setup';
import { FinanceTabs } from '@/components/finance/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Réglages financiers' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Finances"
        description="Facturation automatique, seuil de validation des remises, catégories d’étudiants et types de frais."
        breadcrumbs={[{ label: 'Finances', href: '/finances' }, { label: 'Réglages' }]}
      />
      <FinanceTabs />
      <FinanceSettingsForm />
    </div>
  );
}
