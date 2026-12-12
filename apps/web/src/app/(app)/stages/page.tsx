import type { Metadata } from 'next';
import Link from 'next/link';
import { InternshipsList } from '@/components/internships/internships-list';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Stages' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Stages"
        description="Stages des étudiants : lieu, encadreur, présences, évaluations et validation."
        actions={
          <Link
            href="/stages/partenaires"
            className="text-sm font-medium text-primary hover:underline"
          >
            Partenaires et terrains de stage →
          </Link>
        }
      />
      <InternshipsList />
    </div>
  );
}
