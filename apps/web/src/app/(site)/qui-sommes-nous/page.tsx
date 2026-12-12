import type { Metadata } from 'next';
import { KeyFigures } from '@/site/components/home';
import { AboutBlock, MissionVisionBlock } from '@/site/components/institut-page';
import { SiteHero } from '@/site/components/site-hero';
import { photo } from '@/site/content/site';

export const metadata: Metadata = {
  title: { absolute: 'Qui sommes-nous ? – IUP-Santé' },
  description:
    'Présentation de l’IUP-Santé : établissement privé d’enseignement supérieur en santé, agréments officiels et expérience.',
};

export default function Page() {
  return (
    <>
      <SiteHero
        title="Qui sommes-nous ?"
        crumbs={[{ label: 'Institut', href: '/institut' }, { label: 'Qui sommes-nous ?' }]}
        image={photo('institut-facade')}
        alt="Bâtiment de l’IUP-Santé"
      />
      <AboutBlock />
      <MissionVisionBlock />
      <KeyFigures />
    </>
  );
}
