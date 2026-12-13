import type { Metadata } from 'next';
import { SecurityLog } from '@/components/platform/security-log';

export const metadata: Metadata = { title: 'Journal de sécurité' };

export default function Page() {
  return <SecurityLog />;
}
