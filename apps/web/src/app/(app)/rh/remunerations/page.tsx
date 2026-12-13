import type { Metadata } from 'next';
import { Payroll } from '@/components/hr/payroll';
import { HrTabs } from '@/components/hr/common';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Rémunérations' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Rémunérations"
        description="Éléments de rémunération du mois, à exporter vers le logiciel de paie."
      />
      <HrTabs />
      <Payroll />
    </div>
  );
}
