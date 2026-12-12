import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { EmptyPage } from '@/site/components/pages';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Bibliothèque numérique – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner
        title="Bibliothèque numérique"
        crumbs={[{ label: 'Bibliothèque numérique' }]}
        image={DEFAULT_BANNER}
      />
      <EmptyPage />
    </>
  );
}
