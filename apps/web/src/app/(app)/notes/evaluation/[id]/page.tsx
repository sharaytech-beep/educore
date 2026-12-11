import type { Metadata } from 'next';
import { GradeSheet } from '@/components/grades/sheet';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Saisie des notes' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Saisie des notes"
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Notes', href: '/notes' },
          { label: 'Évaluation' },
        ]}
      />
      <GradeSheet assessmentId={id} />
    </div>
  );
}
