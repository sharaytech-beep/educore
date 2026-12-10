import type { ReactNode } from 'react';
import { InstitutionTabs } from '@/components/institution/tabs';
import { PageHeader } from '@/components/ui/page-header';

export default function InstitutionLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Établissement"
        description="Identité, sites, salles, calendrier académique, signataires et numérotation des documents."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Établissement' }]}
      />
      <InstitutionTabs />
      {children}
    </div>
  );
}
