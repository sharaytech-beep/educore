import type { Metadata } from 'next';
import { LeavesAdmin } from '@/components/hr/leaves-admin';
import { HrTabs } from '@/components/hr/common';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Congés du personnel' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Congés du personnel"
        description="Demandes de congé à traiter et historique des décisions."
      />
      <HrTabs />
      <LeavesAdmin />
    </div>
  );
}
