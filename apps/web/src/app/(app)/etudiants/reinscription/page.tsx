import type { Metadata } from 'next';
import { BulkReenroll } from '@/components/students/reenroll';
import { StudentsTabs } from '@/components/students/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Réinscription en masse' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Étudiants"
        description="Réinscription d’une classe entière dans l’année suivante, en une seule opération."
        breadcrumbs={[
          { label: 'Scolarité' },
          { label: 'Étudiants', href: '/etudiants' },
          { label: 'Réinscription' },
        ]}
      />
      <StudentsTabs />
      <BulkReenroll />
    </div>
  );
}
