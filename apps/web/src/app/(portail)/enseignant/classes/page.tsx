import type { Metadata } from 'next';
import { TeacherClassesPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Mes classes' };

export default function Page() {
  return <TeacherClassesPage />;
}
