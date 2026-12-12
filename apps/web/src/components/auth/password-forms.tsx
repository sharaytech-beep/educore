'use client';

import { passwordSchema } from '@educore/validation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';

const PASSWORD_HINT = 'Au moins 10 caractères, avec au moins une lettre et un chiffre.';

/** Vérifie le nouveau mot de passe et sa confirmation avant l'envoi (l'API revérifie). */
function checkNewPassword(password: string, confirmation: string): string | null {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Mot de passe invalide.';
  if (password !== confirmation) return 'Les deux mots de passe ne correspondent pas.';
  return null;
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const result = await apiFetch('/auth/password/forgot', { body: { email } });
    setLoading(false);
    if (result.ok) setSent(true);
    else setError(result.error);
  }

  if (sent) {
    return (
      <div className="space-y-4">
        <Alert tone="success">
          Si un compte existe pour cette adresse, un lien de réinitialisation vient d’y être envoyé.
          Il est valable 30 minutes.
        </Alert>
        <Link href="/connexion" className="block text-center text-sm text-primary hover:underline">
          Retour à la connexion
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      <Field
        label="Adresse e-mail"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError(error, 'email')}
      />
      <Button type="submit" className="w-full" loading={loading}>
        Recevoir un lien
      </Button>
      <Link href="/connexion" className="block text-center text-sm text-primary hover:underline">
        Retour à la connexion
      </Link>
    </form>
  );
}

export function ResetPasswordForm({ token, next }: { token: string; next?: string }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = checkNewPassword(password, confirmation);
    setLocalError(problem);
    if (problem) return;
    setLoading(true);
    setError(null);
    const result = await apiFetch('/auth/password/reset', { body: { token, password } });
    setLoading(false);
    if (result.ok) setDone(true);
    else setError(result.error);
  }

  if (done) {
    return (
      <div className="space-y-4">
        <Alert tone="success">
          Votre mot de passe est modifié. Toutes vos sessions ont été fermées.
        </Alert>
        <Link
          href={next ?? '/connexion'}
          className="block text-center text-sm text-primary hover:underline"
        >
          {next ? 'Accéder à mon espace candidat' : 'Se connecter'}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <Alert tone="error">{error.message}</Alert>}
      <Field
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint={PASSWORD_HINT}
        error={localError ?? fieldError(error, 'password')}
      />
      <Field
        label="Confirmation"
        type="password"
        autoComplete="new-password"
        required
        value={confirmation}
        onChange={(e) => setConfirmation(e.target.value)}
      />
      <Button type="submit" className="w-full" loading={loading}>
        Enregistrer
      </Button>
    </form>
  );
}

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const router = useRouter();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = checkNewPassword(newPassword, confirmation);
    setLocalError(problem);
    if (problem) return;
    setLoading(true);
    setError(null);
    const result = await apiFetch('/auth/password/change', {
      body: { currentPassword, newPassword },
    });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (forced) {
      router.replace('/');
      router.refresh();
    } else {
      setDone(true);
      setCurrent('');
      setNew('');
      setConfirmation('');
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {forced && (
        <Alert tone="warning">
          Pour votre sécurité, choisissez un nouveau mot de passe avant de continuer.
        </Alert>
      )}
      {done && (
        <Alert tone="success">Mot de passe modifié. Vos autres sessions ont été fermées.</Alert>
      )}
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      <Field
        label="Mot de passe actuel"
        type="password"
        autoComplete="current-password"
        required
        value={currentPassword}
        onChange={(e) => setCurrent(e.target.value)}
        error={fieldError(error, 'currentPassword')}
      />
      <Field
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        required
        value={newPassword}
        onChange={(e) => setNew(e.target.value)}
        hint={PASSWORD_HINT}
        error={localError ?? fieldError(error, 'newPassword')}
      />
      <Field
        label="Confirmation"
        type="password"
        autoComplete="new-password"
        required
        value={confirmation}
        onChange={(e) => setConfirmation(e.target.value)}
      />
      <Button type="submit" className="w-full" loading={loading}>
        Changer le mot de passe
      </Button>
    </form>
  );
}
