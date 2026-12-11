import type { Metadata } from 'next';
import { CreateStudent } from '@/components/students/student-form';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Nouvel étudiant' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Nouvel étudiant"
        description="Le matricule est attribué à l’enregistrement. Les dossiers ressemblants vous sont signalés."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Étudiants', href: '/etudiants' },
          { label: 'Nouveau' },
        ]}
      />
      <CreateStudent />
    </div>
  );
}
