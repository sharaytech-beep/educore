import type { Metadata } from 'next';
import { MyAlumniOffers, MyAlumniTabs } from '@/components/alumni/my-alumni';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Offres aux anciens' };

export default function Page() {
  return (
    <>
      <PortalTitle
        title="Espace anciens"
        description="Offres d’emploi et de stage publiées par l’établissement."
      />
      <div className="space-y-5">
        <MyAlumniTabs />
        <MyAlumniOffers />
      </div>
    </>
  );
}
