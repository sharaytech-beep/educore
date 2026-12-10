'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiFetch, type ApiError } from '@/lib/api-client';

interface SetupData {
  secret: string;
  otpauthUri: string;
  qrCodeDataUrl: string;
}

/** Configuration du MFA : QR code, saisie d'un premier code, puis remise des codes de secours. */
export function MfaSetup() {
  const router = useRouter();
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    setError(null);
    const result = await apiFetch<SetupData>('/auth/mfa/setup', { method: 'POST' });
    setLoading(false);
    if (result.ok) setSetup(result.data);
    else setError(result.error);
  }

  async function activate(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const result = await apiFetch<{ recoveryCodes: string[] }>('/auth/mfa/activate', {
      body: { code: code.replace(/\s/g, '') },
    });
    setLoading(false);
    if (result.ok) setRecoveryCodes(result.data.recoveryCodes);
    else setError(result.error);
  }

  if (recoveryCodes) {
    return (
      <div className="space-y-4">
        <Alert tone="success">La double authentification est activée.</Alert>
        <p className="text-sm text-navy">
          Conservez ces <strong>codes de secours</strong> en lieu sûr (imprimés ou dans un
          gestionnaire de mots de passe). Chacun permet une connexion si vous n’avez plus votre
          téléphone. Ils ne seront plus affichés.
        </p>
        <ul className="grid grid-cols-2 gap-2 rounded-md bg-surface p-4 font-mono text-sm text-navy">
          {recoveryCodes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <label className="flex items-center gap-2 text-sm text-navy">
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          J’ai conservé mes codes de secours.
        </label>
        <Button
          className="w-full"
          disabled={!saved}
          onClick={() => {
            router.replace('/');
            router.refresh();
          }}
        >
          Continuer
        </Button>
      </div>
    );
  }

  if (!setup) {
    return (
      <div className="space-y-4">
        {error && <Alert tone="error">{error.message}</Alert>}
        <p className="text-sm text-navy">
          Votre rôle donne accès à des données sensibles : la double authentification est
          obligatoire. Installez une application d’authentification (Google Authenticator, Microsoft
          Authenticator, FreeOTP…) sur votre téléphone.
        </p>
        <Button className="w-full" onClick={start} loading={loading}>
          Commencer la configuration
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={activate} className="space-y-4" noValidate>
      {error && <Alert tone="error">{error.details?.[0]?.message ?? error.message}</Alert>}
      <p className="text-sm text-navy">1. Scannez ce QR code avec votre application.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- image générée par l'API (data URL) */}
      <img
        src={setup.qrCodeDataUrl}
        alt="QR code de configuration"
        width={220}
        height={220}
        className="mx-auto"
      />
      <p className="text-sm text-muted">
        Impossible de scanner ? Saisissez cette clé :{' '}
        <code className="break-all font-mono text-navy">{setup.secret}</code>
      </p>
      <Field
        label="2. Saisissez le code à 6 chiffres affiché"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        required
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <Button type="submit" className="w-full" loading={loading}>
        Activer
      </Button>
    </form>
  );
}
