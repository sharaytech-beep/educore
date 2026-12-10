import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { VerifyEmail } from '@/components/auth/verify-email';
import { Alert } from '@/components/ui/alert';

export const metadata: Metadata = { title: 'Confirmer mon adresse e-mail' };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <AuthCard title="Confirmer mon adresse e-mail">
      {token ? <VerifyEmail token={token} /> : <Alert tone="error">Ce lien est incomplet.</Alert>}
    </AuthCard>
  );
}
