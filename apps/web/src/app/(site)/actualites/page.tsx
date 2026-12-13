import type { Metadata } from 'next';
import { NewsPage } from '@/site/components/news-page';
import { SiteHero } from '@/site/components/site-hero';
import { photo } from '@/site/content/site';

export const metadata: Metadata = {
  title: { absolute: 'Actualités – IUP-Santé' },
  description: 'Les actualités santé publiées par l’IUP-Santé.',
};

export default function Page() {
  return (
    <>
      <SiteHero
        title="Actualités"
        crumb="Actualités"
        subtitle="Les actualités santé publiées par l’IUP-Santé."
        image={photo('campus-etudiantes')}
        alt="Étudiantes de l’IUP-Santé en séance de travail"
      />
      <NewsPage />
    </>
  );
}
