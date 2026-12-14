import type { Metadata } from 'next';
import { AdmissionForm } from '@/site/components/admission-form';
import { PageBanner, Title } from '@/site/components/chrome';
import { getT } from '@/site/i18n/server';
import { DEFAULT_BANNER, SITE } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Admission – IUP-Santé' } };

/**
 * Demande d'admission : formulaire du site, enregistré directement dans les admissions d'EDUCORE (compte candidat créé
 * avec l'e-mail ; suivi du dossier et pièces dans l'espace candidat /candidater/iup-sante).
 */
export default async function Page() {
  const T = await getT();
  return (
    <>
      <PageBanner
        title="Demande d'Admission"
        crumbs={[{ label: 'Admission' }]}
        image={DEFAULT_BANNER}
      />
      <section className="mx-auto max-w-[1140px] px-4 py-8">
        <Title>{T("Demande d'Admission")}</Title>
        <AdmissionForm slug={SITE.institutionSlug} />
      </section>
    </>
  );
}
