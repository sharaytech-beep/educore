import type { Metadata } from 'next';

import { GovernanceBlock, GovernanceDetailBlock, TeamBlock } from '@/site/components/institut-page';
import { SiteHero } from '@/site/components/site-hero';
import { photo } from '@/site/content/site';

export const metadata: Metadata = {
  title: { absolute: 'Gouvernance – IUP-Santé' },
  description:
    'Gouvernance de l’IUP-Santé : organes délibérants, organes exécutifs et équipe de direction.',
};

export default function Page() {
  return (
    <>
      <SiteHero
        title="Gouvernance"
        crumbs={[{ label: 'Institut', href: '/institut' }, { label: 'Gouvernance' }]}
        image={photo('institut-promotion')}
        alt="Une promotion de l’IUP-Santé"
      />
      <GovernanceBlock />
      <GovernanceDetailBlock />
      <TeamBlock />
    </>
  );
}
