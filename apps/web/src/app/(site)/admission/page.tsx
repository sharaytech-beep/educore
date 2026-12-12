import type { Metadata } from 'next';
import { AdmissionForm } from '@/site/components/admission-form';
import { PageBanner, Title } from '@/site/components/chrome';
import { DEFAULT_BANNER, SITE } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Admission – IUP-Santé' } };

/**
 * Demande d'admission : formulaire du site, enregistré directement dans les admissions d'EDUCORE (compte candidat créé
 * avec l'e-mail ; suivi du dossier et pièces dans l'espace candidat /candidater/iup-sante).
 */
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
        <AdmissionForm slug={SITE.institutionSlug} />
      </section>
    </>
  );
}
