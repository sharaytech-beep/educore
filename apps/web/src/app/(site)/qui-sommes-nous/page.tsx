import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { KeyFigures } from '@/site/components/home';
import { AboutSection } from '@/site/components/institut';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Qui sommes-nous ? – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <PageBanner
        title="Qui sommes-nous ?"
        crumbs={[{ label: 'Qui sommes-nous ?' }]}
        image={DEFAULT_BANNER}
      />
      <AboutSection />
      <KeyFigures />
    </>
  );
}
