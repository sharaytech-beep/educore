import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FacilitiesTabs } from '@/components/facilities/common';
import { EquipmentList } from '@/components/facilities/equipment-list';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Matériel' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Infrastructures"
        description="Inventaire numéroté du matériel : emplacement, attribution, garantie et état."
      />
      <FacilitiesTabs />
      <Suspense>
        <EquipmentList />
      </Suspense>
    </div>
  );
}
