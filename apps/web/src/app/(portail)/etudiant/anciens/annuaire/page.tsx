import type { Metadata } from 'next';
import { AlumniDirectory } from '@/components/alumni/directory';
import { MyAlumniTabs } from '@/components/alumni/my-alumni';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Annuaire des anciens' };

export default function Page() {
  return (
    <>
      <PortalTitle
        title="Espace anciens"
        description="Retrouvez les anciens qui ont accepté de figurer dans l’annuaire."
      />
      <div className="space-y-5">
        <MyAlumniTabs />
        <AlumniDirectory profileHref="/etudiant/anciens" />
      </div>
    </>
  );
}
