import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { MfaVerifyForm } from '@/components/auth/mfa-verify-form';
import { getMe, nextStepFor } from '@/lib/session';

export const metadata: Metadata = { title: 'Code de connexion' };

function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

export default async function MfaVerifyPage() {
  const me = await getMe();
  if (!me) redirect('/connexion');
  if (me.state !== 'mfa_required') redirect(nextStepFor(me) ?? '/');
  const to = maskEmail(me.user.email);
  return (
    <AuthCard
      title="Vérifiez votre e-mail"
      description={
        <>
          Nous avons envoyé un code à 6 chiffres à <strong className="text-navy">{to}</strong>. Il
          est valable 10 minutes.
        </>
      }
    >
      <MfaVerifyForm />
    </AuthCard>
  );
}
