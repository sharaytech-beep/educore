import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { MfaVerifyForm } from '@/components/auth/mfa-verify-form';
import { getMe, nextStepFor } from '@/lib/session';

export const metadata: Metadata = { title: 'Double authentification' };

export default async function MfaVerifyPage() {
  const me = await getMe();
  if (!me) redirect('/connexion');
  if (me.state !== 'mfa_required') redirect(nextStepFor(me) ?? '/');
  return (
    <AuthCard
      title="Double authentification"
      description="Saisissez le code affiché par votre application."
    >
      <MfaVerifyForm />
    </AuthCard>
  );
}
