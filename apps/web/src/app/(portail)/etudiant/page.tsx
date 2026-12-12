import type { Metadata } from 'next';
import { StudentHome } from '@/components/portal/home';

export const metadata: Metadata = { title: 'Mon espace' };

export default function Page() {
  return <StudentHome />;
}
