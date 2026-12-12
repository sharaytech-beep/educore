import type { Metadata } from 'next';
import { InternshipsList } from '@/components/internships/internships-list';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Stages' };

export default function Page() {
  return (
    <>
      <PortalTitle
        title="Stages"
        description="Les stagiaires que vous encadrez ou suivez : présences, carnet et évaluations."
      />
      <InternshipsList basePath="/enseignant/stages" />
    </>
  );
}
