import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { InstitutionPicker } from '@/components/auth/institution-picker';
import { LogoutButton } from '@/components/auth/logout-button';
import { getMe, nextStepFor } from '@/lib/session';

export const metadata: Metadata = { title: 'Choisir un établissement' };

export default async function ChooseInstitutionPage() {
  const me = await getMe();
  if (!me) redirect('/connexion');
  if (me.state !== 'active') redirect(nextStepFor(me) ?? '/');
  return (
    <AuthCard
      title="Choisir un établissement"
      description="Vous avez accès à plusieurs établissements."
    >
      <InstitutionPicker
        institutions={me.institutions}
        activeId={me.activeInstitution?.id ?? null}
      />
      <div className="mt-6 text-center text-sm">
        <LogoutButton variant="link" />
      </div>
    </AuthCard>
  );
}
