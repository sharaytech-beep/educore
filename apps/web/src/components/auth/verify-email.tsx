'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { apiFetch, type ApiError } from '@/lib/api-client';

/** Confirmation par un clic (et non à l'ouverture) : les antivirus de messagerie qui suivent les liens ne la déclenchent pas. */
export function VerifyEmail({ token }: { token: string }) {
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function confirm() {
    setLoading(true);
    const result = await apiFetch('/auth/email/verify', { body: { token } });
    setLoading(false);
    if (result.ok) setDone(true);
    else setError(result.error);
  }

  if (done) {
    return (
      <div className="space-y-4">
        <Alert tone="success">Votre adresse e-mail est confirmée.</Alert>
        <Link href="/" className="block text-center text-sm text-primary hover:underline">
          Continuer
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {error && <Alert tone="error">{error.message}</Alert>}
      <Button className="w-full" onClick={confirm} loading={loading}>
        Confirmer mon adresse
      </Button>
    </div>
  );
}
