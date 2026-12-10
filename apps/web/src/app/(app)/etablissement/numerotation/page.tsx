import type { Metadata } from 'next';
import { Numbering } from '@/components/institution/numbering';

export const metadata: Metadata = { title: 'Numérotation' };

export default function NumberingPage() {
  return <Numbering />;
}
