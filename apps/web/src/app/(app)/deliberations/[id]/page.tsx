import type { Metadata } from 'next';
import { DeliberationView } from '@/components/deliberations/detail';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Délibération' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Délibération"
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Délibérations', href: '/deliberations' },
          { label: 'Délibération' },
        ]}
      />
      <DeliberationView id={id} />
    </div>
  );
}
