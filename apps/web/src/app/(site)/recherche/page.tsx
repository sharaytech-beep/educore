import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { EmptyPage } from '@/site/components/pages';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Recherche – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner title="Recherche" crumbs={[{ label: 'Recherche' }]} image={DEFAULT_BANNER} />
      <EmptyPage
        links={[
          { href: '/politique-de-recherche', label: 'Politique de recherche' },
          { href: '/bibliotheque-numerique', label: 'Bibliothèque numérique' },
        ]}
      />
    </>
  );
}
