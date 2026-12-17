'use client';

import type { MeResponse } from '@educore/validation';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { pathAfterLogin } from '@/lib/navigation';

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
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

  const watchCaps = (e: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(e.getModifierState('CapsLock'));

  return (
    <form onSubmit={onSubmit} className="space-y-5 [@media(max-height:720px)]:space-y-3" noValidate>
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      <Field
        label="Adresse e-mail"
        type="email"
        autoComplete="username"
        inputMode="email"
        placeholder="vous@etablissement.sn"
        required
        autoFocus
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError(error, 'email')}
        leading={<Mail className="size-4" />}
        className="h-12 rounded-xl bg-surface/60 focus:bg-white"
      />
      <div className="space-y-2">
        <Field
          label="Mot de passe"
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={watchCaps}
          onKeyUp={watchCaps}
          onBlur={() => setCapsLock(false)}
          error={fieldError(error, 'password')}
          hint={capsLock ? 'Majuscules activées.' : undefined}
          leading={<Lock className="size-4" />}
          className="h-12 rounded-xl bg-surface/60 focus:bg-white"
          trailing={
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              className="flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-navy focus-visible:outline-2 focus-visible:outline-ring"
              aria-label={visible ? 'Masquer la saisie' : 'Afficher la saisie'}
              aria-pressed={visible}
            >
              {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          }
        />
        <div className="text-right">
          <Link
            href="/mot-de-passe-oublie"
            className="text-sm font-medium text-primary hover:underline"
          >
            Mot de passe oublié ?
          </Link>
        </div>
      </div>
      <Button
        type="submit"
        className="h-12 w-full rounded-xl bg-gradient-to-r from-[#8B3DFF] to-primary text-[0.95rem] shadow-lg shadow-primary/30 hover:brightness-110"
        loading={loading}
      >
        Se connecter
        {!loading && <ArrowRight className="size-4" aria-hidden />}
      </Button>
      <p className="text-center text-xs leading-relaxed text-muted">
        Étudiants, parents et enseignants : utilisez le compte reçu par e-mail de votre
        établissement.
      </p>
      <p className="text-center text-xs">
        <Link href="/application" className="font-medium text-primary hover:underline">
          Installer l’application sur mon téléphone
        </Link>
      </p>
    </form>
  );
}
