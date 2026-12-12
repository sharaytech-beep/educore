import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { GovernanceSection } from '@/site/components/institut';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Direction & Gouvernance – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner
        title="Gouvernance"
        crumbs={[{ label: 'Direction & Gouvernance' }]}
        image={DEFAULT_BANNER}
      />
      <GovernanceSection withIntro />
    </>
  );
}
