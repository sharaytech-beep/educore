import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { VideosSection } from '@/site/components/videos-section';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = {
  title: { absolute: 'Vidéos – IUP-Santé' },
  description: 'Les vidéos de la chaîne YouTube de l’IUP-Santé.',
};

/** Vidéos de la chaîne YouTube de l'institut, lues dans son flux public (mises à jour d'elles-mêmes). */
export default function Page() {
  return (
    <>
      <PageBanner
        title="Vidéos"
        crumbs={[{ label: 'Actualités', href: '/actualites' }, { label: 'Vidéos' }]}
        image={DEFAULT_BANNER}
      />
      <VideosSection layout="grid" />
    </>
  );
}
