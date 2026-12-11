import type { Metadata } from 'next';
import { CandidatePortal } from '@/components/candidate/portal';
import { ToastProvider } from '@/components/ui/toast';

export const metadata: Metadata = { title: 'Candidature en ligne' };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <ToastProvider>
      <CandidatePortal slug={slug} />
    </ToastProvider>
  );
}
