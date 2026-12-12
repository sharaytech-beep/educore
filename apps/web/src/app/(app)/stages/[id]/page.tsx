import type { Metadata } from 'next';
import { InternshipDetail } from '@/components/internships/internship-detail';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Stage' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Stage"
        breadcrumbs={[{ label: 'Stages', href: '/stages' }, { label: 'Fiche du stage' }]}
      />
      <InternshipDetail id={id} />
    </div>
  );
}
