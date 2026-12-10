import type { Metadata } from 'next';
import { Signatories } from '@/components/institution/signatories';

export const metadata: Metadata = { title: 'Signataires' };

export default function SignatoriesPage() {
  return <Signatories />;
}
