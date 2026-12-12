import type { PortalMeDto } from '@educore/validation';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { serverApi } from '@/lib/session';
import { PortalShell, type PortalKind } from './shell';

/**
 * Layout serveur d'un portail : le compte doit y avoir accès (dossier étudiant lié, profil enseignant, enfant lié),
 * sinon retour à l'accueil. L'API reste seule juge de chaque donnée affichée.
 */
export async function PortalLayout({ kind, children }: { kind: PortalKind; children: ReactNode }) {
  const result = await serverApi<PortalMeDto>('/portal/me');
  if (!result.ok || !result.data.portals.includes(kind)) redirect('/');
  return (
    <Suspense>
      <PortalShell kind={kind} portal={result.data}>
        {children}
      </PortalShell>
    </Suspense>
  );
}
