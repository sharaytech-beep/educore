import type { Metadata } from 'next';
import { MyAlumni, MyAlumniTabs } from '@/components/alumni/my-alumni';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Espace anciens' };

export default function Page() {
  return (
    <>
      <PortalTitle
        title="Espace anciens"
        description="Vos diplômes et, si vous le souhaitez, votre parcours après l’école."
      />
      <div className="space-y-5">
        <MyAlumniTabs />
        <MyAlumni />
      </div>
    </>
  );
}
