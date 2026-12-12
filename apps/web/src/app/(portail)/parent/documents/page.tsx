import type { Metadata } from 'next';
import { GuardianSectionPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Documents' };

export default function Page() {
  return <GuardianSectionPage section="documents" />;
}
