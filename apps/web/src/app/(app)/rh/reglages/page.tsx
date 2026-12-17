import type { Metadata } from 'next';
import { HrSettings } from '@/components/hr/hr-settings';
import { HrTabs } from '@/components/hr/common';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Réglages RH' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader title="Réglages RH" description="Réglages du personnel de l’établissement." />
      <HrTabs />
      <HrSettings />
    </div>
  );
}
