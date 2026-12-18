import type { Metadata } from 'next';
import { CurriculumEditor } from '@/components/academics/curricula';

export const metadata: Metadata = { title: 'Programme des cours' };

export default async function CurriculumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CurriculumEditor id={id} />;
}
