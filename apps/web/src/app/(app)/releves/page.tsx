import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DeliberationsList } from '@/components/deliberations/list';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Relevés et diplômes' };

/** Accès direct aux documents des promotions : année → niveau → filière → relevés de chaque étudiant. */
export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Relevés et diplômes"
        description="Choisissez l’année puis la filière et la classe : relevés de chaque semestre, attestations et diplômes (depuis la délibération de l’année)."
        breadcrumbs={[{ label: 'Scolarité' }, { label: 'Relevés et diplômes' }]}
      />
      <Suspense>
        <DeliberationsList documents />
      </Suspense>
    </div>
  );
}
