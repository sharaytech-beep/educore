import type { Metadata } from 'next';
import { EmployeeDetail } from '@/components/hr/employee-detail';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Fiche employé' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Fiche employé"
        breadcrumbs={[{ label: 'Ressources humaines', href: '/rh' }, { label: 'Fiche employé' }]}
      />
      <EmployeeDetail id={id} />
    </div>
  );
}
