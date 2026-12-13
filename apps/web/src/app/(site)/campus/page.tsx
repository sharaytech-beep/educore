import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { CampusContent } from '@/site/components/pages';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Campus – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner title="Campus" crumbs={[{ label: 'Campus' }]} image={DEFAULT_BANNER} />
      <CampusContent />
    </>
  );
}
