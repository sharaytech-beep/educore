import type { Metadata } from 'next';
import { PageBanner } from '@/site/components/chrome';
import { ResearchPolicyContent } from '@/site/components/pages';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = {
  title: { absolute: 'Politique de recherche et Publication – IUP-Santé' },
};

export default function Page() {
  return (
    <>
      <PageBanner
        title="Politique de Recherche & Publication"
        crumbs={[{ label: 'Politique de recherche et Publication' }]}
        image={DEFAULT_BANNER}
      />
      <ResearchPolicyContent />
    </>
  );
}
