import type { Metadata } from 'next';
import { Frameworks } from '@/components/internships/frameworks';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Référentiels de compétences' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Référentiels de compétences"
        description="Compétences et actes du carnet de stage, par formation : à observer ou à réaliser sous supervision."
      />
      <Frameworks />
    </div>
  );
}
