import type { Metadata } from 'next';
import { ExceptionalAccessList } from '@/components/institution/exceptional-access';

export const metadata: Metadata = { title: 'Accès exceptionnels' };

export default function Page() {
  return <ExceptionalAccessList />;
}
