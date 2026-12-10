import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { MfaSetup } from '@/components/auth/mfa-setup';
import { getMe, nextStepFor } from '@/lib/session';

export const metadata: Metadata = { title: 'Configurer la double authentification' };

export default async function MfaSetupPage() {
  const me = await getMe();
  if (!me) redirect('/connexion');
  // Accessible pour la configuration obligatoire, ou volontairement depuis une session complète.
  if (me.state !== 'mfa_setup_required' && (me.state !== 'active' || me.user.mfaEnabled)) {
    redirect(nextStepFor(me) ?? '/');
  }
  return (
    <AuthCard
      title="Double authentification"
      description="Protégez votre compte avec un code temporaire."
    >
      <MfaSetup />
    </AuthCard>
  );
}
