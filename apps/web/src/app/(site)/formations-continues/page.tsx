import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { EmptyPage } from '@/site/components/pages';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Formations Continues – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner
        title="Formations Continues"
        crumbs={[{ label: 'Formations Continues' }]}
        image={DEFAULT_BANNER}
      />
      <EmptyPage
        links={[
          { href: '/formations', label: 'Nos formations' },
          { href: '/admission', label: 'Demande d’admission' },
        ]}
      />
    </>
  );
}
