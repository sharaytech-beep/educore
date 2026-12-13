import type { Metadata } from 'next';
import { PlatformInstitutionView } from '@/components/platform/institution-detail';

export const metadata: Metadata = { title: 'Établissement client' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlatformInstitutionView id={id} />;
}
