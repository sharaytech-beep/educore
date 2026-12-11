import type { Metadata } from 'next';
import { TeachersList } from '@/components/teachers/list';
import { TeachersTabs } from '@/components/teachers/shared';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Enseignants' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Enseignants"
        description="Permanents et vacataires : profils, contrats, disponibilités et affectations."
        breadcrumbs={[{ label: 'Pédagogie' }, { label: 'Enseignants', href: '/enseignants' }]}
      />
      <TeachersTabs />
      <TeachersList />
    </div>
  );
}
