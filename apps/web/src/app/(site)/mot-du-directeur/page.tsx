import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { DirectorWordSection } from '@/site/components/institut';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Mot du directeur – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner
        title="Mot du Directeur"
        crumbs={[{ label: 'Institut', href: '/institut' }, { label: 'Mot du Directeur' }]}
        image={DEFAULT_BANNER}
      />
      <DirectorWordSection withPhoto />
    </>
  );
}
