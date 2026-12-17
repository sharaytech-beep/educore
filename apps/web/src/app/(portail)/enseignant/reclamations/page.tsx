import type { Metadata } from 'next';
import { TeacherClaimsPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Réclamations' };

export default function Page() {
  return <TeacherClaimsPage />;
}
