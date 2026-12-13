import type { Metadata } from 'next';
import { MyLeaves } from '@/components/hr/my-leaves';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Mes congés' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Mes congés"
        description="Vos soldes de l’année, vos demandes et leur suivi. Les jours sont comptés en jours ouvrés."
      />
      <MyLeaves />
    </div>
  );
}
