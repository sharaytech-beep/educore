import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthCard } from '@/components/auth/auth-card';
import { ResetPasswordForm } from '@/components/auth/password-forms';
import { Alert } from '@/components/ui/alert';

export const metadata: Metadata = { title: 'Nouveau mot de passe' };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <AuthCard title="Nouveau mot de passe">
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-4">
          <Alert tone="error">Ce lien est incomplet. Faites une nouvelle demande.</Alert>
          <Link
            href="/mot-de-passe-oublie"
            className="block text-center text-sm text-primary hover:underline"
          >
            Mot de passe oublié
          </Link>
        </div>
      )}
    </AuthCard>
  );
}
