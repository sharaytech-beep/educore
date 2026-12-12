import type { ReactNode } from 'react';
import { MeProvider } from '@/components/providers/me-provider';
import { requireMe } from '@/lib/session';

// Chaque page protégée relit la session auprès de l'API : jamais de page servie depuis un cache.
export const dynamic = 'force-dynamic';

/** Portails étudiant, enseignant et parent (module 17) : session complète obligatoire. */
export default async function PortalsLayout({ children }: { children: ReactNode }) {
  const me = await requireMe();
  return <MeProvider me={me}>{children}</MeProvider>;
}
