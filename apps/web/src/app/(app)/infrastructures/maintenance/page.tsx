import type { Metadata } from 'next';

import { FacilitiesTabs } from '@/components/facilities/common';
import { MaintenanceList } from '@/components/facilities/maintenance';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Maintenance' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Infrastructures"
        description="Interventions préventives et correctives sur le matériel et les salles."
      />
      <FacilitiesTabs />
      <MaintenanceList />
    </div>
  );
}
