import type { Metadata } from 'next';
import { ExamSessionView } from '@/components/grades/exams';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Session d’examen' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Session d’examen"
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Notes', href: '/notes' },
          { label: 'Sessions d’examen', href: '/notes/examens' },
          { label: 'Session' },
        ]}
      />
      <ExamSessionView sessionId={id} />
    </div>
  );
}
