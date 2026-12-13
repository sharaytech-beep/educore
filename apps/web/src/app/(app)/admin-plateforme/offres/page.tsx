import type { Metadata } from 'next';
import { PlatformPlans } from '@/components/platform/plans';

export const metadata: Metadata = { title: 'Offres' };

export default function Page() {
  return <PlatformPlans />;
}
