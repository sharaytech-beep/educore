import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DeliberationsList } from '@/components/deliberations/list';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Délibérations' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Délibérations"
        description="Par année, niveau et filière : contrôle des notes, calcul, jury, validation officielle, publication, relevés et attestations."
        breadcrumbs={[{ label: 'Pédagogie' }, { label: 'Délibérations' }]}
      />
      <Suspense>
        <DeliberationsList />
      </Suspense>
    </div>
  );
}
