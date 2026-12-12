import type { Metadata } from 'next';
import { StudentSectionPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Notes' };

export default function Page() {
  return <StudentSectionPage section="notes" />;
}
