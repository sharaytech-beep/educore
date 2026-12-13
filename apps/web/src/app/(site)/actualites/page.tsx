import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { NewsList } from '@/site/components/pages';
import { VideosSection } from '@/site/components/videos-section';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Actualités – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner title="Actualités" crumbs={[{ label: 'Actualités' }]} image={DEFAULT_BANNER} />
      <NewsList />
      <VideosSection layout="side" limit={4} />
    </>
  );
}
