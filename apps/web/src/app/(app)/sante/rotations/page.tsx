import type { Metadata } from 'next';
import { RotationPlans } from '@/components/internships/rotations';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Rotations de stage' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Rotations de stage"
        description="Faites passer une promotion par plusieurs services hospitaliers, sans dépasser leur capacité."
      />
      <RotationPlans />
    </div>
  );
}
