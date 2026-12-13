import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { PlatformTabs } from '@/components/platform/tabs';
import { PageHeader } from '@/components/ui/page-header';
import { requireMe } from '@/lib/session';

/** Console du Super Admin (module 19) : réservée aux comptes de plateforme ; l'API vérifie chaque route. */
export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const me = await requireMe('/admin-plateforme');
  if (!me.user.isPlatformAdmin) notFound();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Console plateforme"
        description="Établissements clients, offres, registre des modules et journal de sécurité. Aucune donnée d’établissement n’est lisible ici sans accès exceptionnel."
        breadcrumbs={[{ label: 'Plateforme' }, { label: 'Console' }]}
      />
      <PlatformTabs />
      {children}
    </div>
  );
}
