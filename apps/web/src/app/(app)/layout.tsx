import type { ReactNode } from 'react';
import { AppHeader } from '@/components/layout/app-header';
import { MeProvider } from '@/components/providers/me-provider';
import { requireMe } from '@/lib/session';

// Chaque page protégée relit la session auprès de l'API : jamais de page servie depuis un cache.
export const dynamic = 'force-dynamic';

/** Espace connecté : session complète obligatoire (MFA validé, mot de passe à jour, établissement choisi). */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireMe();
  return (
    <MeProvider me={me}>
      <AppHeader />
      <main className="mx-auto max-w-6xl p-6">{children}</main>
    </MeProvider>
  );
}
