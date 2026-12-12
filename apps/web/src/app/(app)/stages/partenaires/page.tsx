import type { Metadata } from 'next';
import { PartnersPage } from '@/components/internships/partners';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Partenaires de stage' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Partenaires et terrains de stage"
        description="Hôpitaux, centres de santé et entreprises : conventions, encadreurs et services."
        breadcrumbs={[{ label: 'Stages', href: '/stages' }, { label: 'Partenaires' }]}
      />
      <PartnersPage />
    </div>
  );
}
