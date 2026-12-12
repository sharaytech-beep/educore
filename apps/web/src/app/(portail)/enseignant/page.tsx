import type { Metadata } from 'next';
import { TeacherHome } from '@/components/portal/home';

export const metadata: Metadata = { title: 'Espace enseignant' };

export default function Page() {
  return <TeacherHome />;
}
