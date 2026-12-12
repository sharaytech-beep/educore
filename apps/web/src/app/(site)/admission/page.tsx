import type { Metadata } from 'next';
import { CandidatePortal } from '@/components/candidate/portal';
import { ToastProvider } from '@/components/ui/toast';
import { PageBanner, Title } from '@/site/components/chrome';
import { DEFAULT_BANNER, SITE } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Admission – IUP-Santé' } };

/** Demande d'admission : le formulaire de candidature d'EDUCORE, enregistré directement dans les admissions de l'IUP-Santé. */
export default function Page() {
  return (
    <>
      <PageBanner
        title="Demande d'Admission"
        crumbs={[{ label: 'Admission' }]}
        image={DEFAULT_BANNER}
      />
      <section className="mx-auto max-w-[1140px] px-4 py-8">
        <Title>Demande d&apos;Admission</Title>
        <div className="mt-6 font-sans text-base text-ink">
          <ToastProvider>
            <CandidatePortal slug={SITE.institutionSlug} embedded />
          </ToastProvider>
        </div>
      </section>
    </>
  );
}
