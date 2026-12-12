import type { Metadata } from 'next';
import { GuardianHome } from '@/components/portal/home';

export const metadata: Metadata = { title: 'Espace parent' };

export default function Page() {
  return <GuardianHome />;
}
