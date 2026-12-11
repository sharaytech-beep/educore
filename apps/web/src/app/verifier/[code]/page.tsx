import type { Metadata } from 'next';
import { VerifyResult } from '@/components/verify/verify';

export const metadata: Metadata = { title: 'Vérification de document', robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <VerifyResult code={decodeURIComponent(code)} />;
}
