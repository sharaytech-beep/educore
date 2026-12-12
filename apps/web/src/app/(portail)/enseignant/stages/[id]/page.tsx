import type { Metadata } from 'next';
import { InternshipDetail } from '@/components/internships/internship-detail';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Stage' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PortalTitle title="Stage" />
      <InternshipDetail id={id} />
    </>
  );
}
