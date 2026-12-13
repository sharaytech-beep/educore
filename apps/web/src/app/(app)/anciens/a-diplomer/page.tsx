import type { Metadata } from 'next';
import { AlumniTabs } from '@/components/alumni/common';
import { GraduationCandidates } from '@/components/alumni/candidates';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'À diplômer' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Anciens étudiants"
        description="Étudiants admis en dernière année : confirmez leur diplôme pour les inscrire parmi les anciens."
      />
      <AlumniTabs />
      <GraduationCandidates />
    </div>
  );
}
