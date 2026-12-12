import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { KeyFigures } from '@/site/components/home';
import { MissionVisionSection } from '@/site/components/institut';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Mission – Vision – Valeurs – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner
        title="Mission - Vision - Valeurs"
        crumbs={[{ label: 'Mission – Vision – Valeurs' }]}
        image={DEFAULT_BANNER}
      />
      <MissionVisionSection />
      <KeyFigures />
    </>
  );
}
