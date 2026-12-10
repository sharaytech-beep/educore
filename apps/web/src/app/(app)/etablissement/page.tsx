import { redirect } from 'next/navigation';
import { visibleTabs } from '@/lib/institution-tabs';
import { requireMe } from '@/lib/session';
import { Alert } from '@/components/ui/alert';

/** Ouvre le premier onglet auquel l'utilisateur a accès. */
export default async function InstitutionIndex() {
  const me = await requireMe('/etablissement');
  const first = visibleTabs(me.permissions)[0];
  if (first) redirect(first.href);
  return <Alert tone="info">Vous n’avez accès à aucun paramètre de l’établissement.</Alert>;
}
