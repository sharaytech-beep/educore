import type { Metadata } from 'next';
import { TeacherDetailView } from '@/components/teachers/detail';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Fiche enseignant' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Fiche enseignant"
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Enseignants', href: '/enseignants' },
          { label: 'Fiche' },
        ]}
      />
      <TeacherDetailView id={id} />
    </div>
  );
}
