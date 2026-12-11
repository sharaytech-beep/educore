import type { Metadata } from 'next';
import { Modules } from '@/components/institution/modules';

export const metadata: Metadata = { title: 'Modules' };

export default function ModulesPage() {
  return <Modules />;
}
