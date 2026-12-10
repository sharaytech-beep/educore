import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { ChangePasswordForm } from '@/components/auth/password-forms';
import { getMe, nextStepFor } from '@/lib/session';

export const metadata: Metadata = { title: 'Changer le mot de passe' };

export default async function ChangePasswordPage() {
  const me = await getMe();
  if (!me) redirect('/connexion?suite=/changer-mot-de-passe');
  if (me.state !== 'password_change_required' && me.state !== 'active')
    redirect(nextStepFor(me) ?? '/');
  return (
    <AuthCard title="Changer le mot de passe">
      <ChangePasswordForm forced={me.state === 'password_change_required'} />
    </AuthCard>
  );
}
