import type { Metadata } from 'next';
import { AdmissionForm } from '@/site/components/admission-form';
import { SiteHero } from '@/site/components/site-hero';
import { SITE, photo } from '@/site/content/site';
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
      <SiteHero
        title={t.admission.title}
        crumbs={[{ label: t.menu.admission }]}
        subtitle={t.home.admissionsText}
        image={photo('admission-diplomee')}
        alt=""
      />
      <section className="mx-auto max-w-[1000px] px-5 pt-12 pb-20">
        <div className="rounded-[26px] border border-[#EEE9F1] bg-white p-5 shadow-[0_14px_36px_rgba(37,19,45,0.08)] sm:p-9">
          <AdmissionForm slug={SITE.institutionSlug} />
        </div>
      </section>
    </>
  );
}
