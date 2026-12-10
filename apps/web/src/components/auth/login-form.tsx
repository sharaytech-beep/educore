'use client';

import type { MeResponse } from '@educore/validation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { pathAfterLogin } from '@/lib/navigation';

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const result = await apiFetch<MeResponse>('/auth/login', { body: { email, password } });
    if (!result.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }
    router.replace(pathAfterLogin(result.data, next));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      <Field
        label="Adresse e-mail"
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError(error, 'email')}
      />
      <Field
        label="Mot de passe"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldError(error, 'password')}
      />
      <Button type="submit" className="w-full" loading={loading}>
        Se connecter
      </Button>
      <p className="text-center text-sm">
        <Link href="/mot-de-passe-oublie" className="text-primary hover:underline">
          Mot de passe oublié ?
        </Link>
      </p>
    </form>
  );
}
