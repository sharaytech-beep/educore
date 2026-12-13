import type { Metadata } from 'next';

import { FacilitiesTabs } from '@/components/facilities/common';
import { IncidentsAdmin } from '@/components/facilities/incidents';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Incidents' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Infrastructures"
        description="Signalements du personnel : prise en charge, intervention et réponse au déclarant."
      />
      <FacilitiesTabs />
      <IncidentsAdmin />
    </div>
  );
}
