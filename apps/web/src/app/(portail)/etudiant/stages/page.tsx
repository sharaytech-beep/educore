import type { Metadata } from 'next';
import { InternshipsList } from '@/components/internships/internships-list';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Stages' };

export default function Page() {
  return (
    <>
      <PortalTitle
        title="Stages"
        description="Vos stages, votre carnet de compétences et vos évaluations."
      />
      <InternshipsList basePath="/etudiant/stages" />
    </>
  );
}
