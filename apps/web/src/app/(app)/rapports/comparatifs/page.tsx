import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CompareView } from '@/components/reporting/reports';

export const metadata: Metadata = { title: 'Comparatifs annuels' };

export default function Page() {
  return (
    <Suspense>
      <CompareView />
    </Suspense>
  );
}
