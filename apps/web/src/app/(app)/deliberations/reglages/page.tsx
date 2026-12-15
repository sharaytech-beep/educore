import type { Metadata } from 'next';
import { PromotionExportSettings } from '@/components/deliberations/promotion-export-format';
import { DeliberationSettings } from '@/components/deliberations/settings';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Réglages des délibérations' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Réglages des délibérations"
        description="Modèle de relevé, mentions, cas limites, rattrapage, appréciations et export Excel des promotions."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Délibérations', href: '/deliberations' },
          { label: 'Réglages' },
        ]}
      />
      <DeliberationSettings />
      <PromotionExportSettings />
    </div>
  );
}
