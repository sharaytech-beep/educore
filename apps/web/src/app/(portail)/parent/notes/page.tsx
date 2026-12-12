import type { Metadata } from 'next';
import { GuardianSectionPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Notes' };

export default function Page() {
  return <GuardianSectionPage section="notes" />;
}
