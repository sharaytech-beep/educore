import type { Metadata } from 'next';
import { StudentDetailView } from '@/components/students/detail';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Fiche étudiant' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Fiche étudiant"
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Étudiants', href: '/etudiants' },
          { label: 'Fiche' },
        ]}
      />
      <StudentDetailView id={id} />
    </div>
  );
}
