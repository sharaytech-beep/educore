import type { Metadata } from 'next';
import { EquipmentDetail } from '@/components/facilities/equipment-detail';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Fiche du matériel' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Fiche du matériel"
        breadcrumbs={[
          { label: 'Infrastructures', href: '/infrastructures' },
          { label: 'Matériel', href: '/infrastructures/materiel' },
          { label: 'Fiche' },
        ]}
      />
      <EquipmentDetail id={id} />
    </div>
  );
}
