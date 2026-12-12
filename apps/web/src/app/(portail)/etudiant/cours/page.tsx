import type { Metadata } from 'next';
import { StudentMaterialsPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Cours et supports' };

export default function Page() {
  return <StudentMaterialsPage />;
}
