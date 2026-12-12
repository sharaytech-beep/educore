import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReportView } from '@/components/reporting/reports';

export const metadata: Metadata = { title: 'Rapport pédagogique' };

export default function Page() {
  return (
    <Suspense>
      <ReportView category="academic" />
    </Suspense>
  );
}
