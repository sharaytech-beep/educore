import type { Metadata } from 'next';
import { GradeSheet } from '@/components/grades/sheet';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Saisie des notes' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PortalTitle title="Saisie des notes" />
      <GradeSheet assessmentId={id} />
    </>
  );
}
