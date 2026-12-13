import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import {
  AboutSection,
  DirectorWordSection,
  GovernanceSection,
  MissionVisionSection,
} from '@/site/components/institut';
import { img } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Institut – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner
        title="Institut"
        crumbs={[{ label: 'Institut' }]}
        image={img('2025-09-F1-1-scaled.webp')}
      />
      <AboutSection />
      <GovernanceSection />
      <DirectorWordSection />
      <MissionVisionSection />
    </>
  );
}
