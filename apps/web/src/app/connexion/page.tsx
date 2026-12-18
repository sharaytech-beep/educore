import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AppWelcome } from '@/components/auth/app-welcome';
import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from '@/components/auth/login-form';
import { safeNext } from '@/lib/navigation';
import { getMe, nextStepFor } from '@/lib/session';

export const metadata: Metadata = { title: 'Connexion' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string }>;
}) {
  const { suite } = await searchParams;
  const me = await getMe();
  if (me) redirect(nextStepFor(me) ?? safeNext(suite));
  // Déjà connecté : redirigé ci-dessus vers son espace, sans voir les écrans d'accueil de l'application.
  return (
    <>
      <AppWelcome />
      <AuthCard title="Connexion" description="Accédez à votre espace avec votre adresse e-mail.">
        <LoginForm next={suite} />
      </AuthCard>
    </>
  );
}
