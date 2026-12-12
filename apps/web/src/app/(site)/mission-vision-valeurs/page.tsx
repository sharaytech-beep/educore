import type { Metadata } from 'next';
import { KeyFigures } from '@/site/components/home';
import { MissionVisionBlock, ValuesDetailBlock } from '@/site/components/institut-page';
import { SiteHero } from '@/site/components/site-hero';
import { photo } from '@/site/content/site';

export const metadata: Metadata = {
  title: { absolute: 'Mission – Vision – Valeurs – IUP-Santé' },
  description: 'Mission, vision et valeurs de l’IUP-Santé.',
};

export default function Page() {
  return (
    <>
      <SiteHero
        title="Mission – Vision – Valeurs"
        crumbs={[{ label: 'Institut', href: '/institut' }, { label: 'Mission – Vision – Valeurs' }]}
        image={photo('campus-iup-vue-du-ciel')}
        alt="Les étudiants de l’IUP-Santé forment les lettres « IUP »"
      />
      <MissionVisionBlock />
      <ValuesDetailBlock />
      <KeyFigures />
    </>
  );
}
