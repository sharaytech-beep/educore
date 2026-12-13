import type { Metadata } from 'next';
import { CampusContent } from '@/site/components/pages';
import { SiteHero } from '@/site/components/site-hero';
import { CAMPUS, DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Campus – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <SiteHero
        title="Campus"
        crumb="Campus"
        subtitle={CAMPUS.intro}
        image={DEFAULT_BANNER}
        alt="Vue aérienne du campus de l’IUP-Santé"
      />
      <CampusContent />
    </>
  );
}
