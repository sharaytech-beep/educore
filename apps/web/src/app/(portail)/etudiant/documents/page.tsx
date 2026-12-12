import type { Metadata } from 'next';
import { StudentSectionPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Documents' };

export default function Page() {
  return <StudentSectionPage section="documents" />;
}
