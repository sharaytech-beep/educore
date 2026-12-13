import type { Metadata } from 'next';
import { PlatformOverview } from '@/components/platform/overview';

export const metadata: Metadata = { title: 'Console plateforme' };

export default function Page() {
  return <PlatformOverview />;
}
