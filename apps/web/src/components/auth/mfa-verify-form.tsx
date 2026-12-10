'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { LogoutButton } from './logout-button';

export function MfaVerifyForm() {
  const router = useRouter();
  const [useRecovery, setUseRecovery] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const body = useRecovery ? { recoveryCode: value } : { code: value.replace(/\s/g, '') };
    const result = await apiFetch('/auth/mfa/verify', { body });
    if (!result.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }
    // La page d'accueil redirige vers l'étape suivante si besoin (choix de l'établissement…).
    router.replace('/');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <Alert tone="error">{error.details?.[0]?.message ?? error.message}</Alert>}
      {useRecovery ? (
        <Field
          label="Code de secours"
          autoComplete="one-time-code"
          placeholder="XXXXX-XXXXX"
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          hint="Chaque code de secours ne sert qu’une fois."
        />
      ) : (
        <Field
          label="Code à 6 chiffres"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          hint="Ouvrez votre application d’authentification (Google Authenticator, Microsoft Authenticator…)."
        />
      )}
      <Button type="submit" className="w-full" loading={loading}>
        Valider
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          className="text-primary hover:underline"
          onClick={() => {
            setUseRecovery(!useRecovery);
            setValue('');
            setError(null);
          }}
        >
          {useRecovery ? 'Utiliser un code de l’application' : 'Utiliser un code de secours'}
        </button>
        <LogoutButton variant="link" />
      </div>
    </form>
  );
}
