import type { Metadata } from 'next';
import { MyIncidents } from '@/components/facilities/incidents';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Incidents' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidents"
        description="Signalez une panne ou un problème dans les locaux, et suivez la réponse de la logistique."
      />
      <MyIncidents />
    </div>
  );
}
