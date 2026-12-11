import type { Metadata } from 'next';
import { VerifyHome } from '@/components/verify/verify';

export const metadata: Metadata = { title: 'Vérification de document' };

export default function Page() {
  return <VerifyHome />;
}
