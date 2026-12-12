import type { Metadata } from 'next';
import { TeacherMaterialsPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Supports de cours' };

export default function Page() {
  return <TeacherMaterialsPage />;
}
