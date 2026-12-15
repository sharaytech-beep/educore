import type { Metadata } from 'next';
import { HelpCenter } from '@/components/help/help-center';
import { PageHeader } from '@/components/ui/page-header';
import { requireMe } from '@/lib/session';

export const metadata: Metadata = { title: 'Aide' };

export default async function HelpPage() {
  await requireMe('/aide');
  return (
    <div className="space-y-6">
      <PageHeader
        title="Aide"
        description="Le mode d’emploi d’EDUCORE, étape par étape. Le bouton « ? » en haut de chaque écran ouvre directement la rubrique concernée."
      />
      <HelpCenter />
    </div>
  );
}
