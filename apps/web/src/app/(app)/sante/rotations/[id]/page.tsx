import type { Metadata } from 'next';
import { RotationGrid } from '@/components/internships/rotations';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Plan de rotations' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Plan de rotations"
        breadcrumbs={[{ label: 'Rotations', href: '/sante/rotations' }, { label: 'Plan' }]}
      />
      <RotationGrid id={id} />
    </div>
  );
}
