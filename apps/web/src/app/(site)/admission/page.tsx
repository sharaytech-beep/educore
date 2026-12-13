import type { Metadata } from 'next';
import { AdmissionForm } from '@/site/components/admission-form';
import { PageBanner, Title } from '@/site/components/chrome';
import { DEFAULT_BANNER, SITE } from '@/site/content/site';
import { getDict } from '@/site/i18n/server';

export const metadata: Metadata = { title: { absolute: 'Admission – IUP-Santé' } };

/**
 * Demande d'admission : formulaire du site, enregistré directement dans les admissions d'EDUCORE (compte candidat créé
 * avec l'e-mail ; suivi du dossier et pièces dans l'espace candidat /candidater/iup-sante).
 */
export default async function Page() {
  const { t } = await getDict();
  return (
    <>
      <PageBanner
        title={t.admission.title}
        crumbs={[{ label: t.menu.admission }]}
        image={DEFAULT_BANNER}
      />
      <section className="mx-auto max-w-[1140px] px-4 py-8">
        <Title>{t.admission.title}</Title>
        <AdmissionForm slug={SITE.institutionSlug} />
      </section>
    </>
  );
}
