import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GradingRules } from '@/components/academics/grading-rules';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Règles de calcul' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Règles de calcul"
        description="Barèmes, compensation et règles de validation, versionnés et paramétrés par établissement, diplôme ou formation."
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Structure académique', href: '/academique' },
          { label: 'Règles de calcul' },
        ]}
      />
      <Suspense>
        <GradingRules />
      </Suspense>
    </div>
  );
}
