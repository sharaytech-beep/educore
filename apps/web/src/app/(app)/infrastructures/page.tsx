import type { Metadata } from 'next';

import { FacilitiesTabs } from '@/components/facilities/common';
import { FacilitiesOverview } from '@/components/facilities/overview';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Infrastructures' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Infrastructures"
        description="Bâtiments, matériel, maintenance et incidents de l’établissement."
      />
      <FacilitiesTabs />
      <FacilitiesOverview />
    </div>
  );
}
