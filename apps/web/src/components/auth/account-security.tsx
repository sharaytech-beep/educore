'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMe } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { apiFetch, type ApiError } from '@/lib/api-client';

/** État de sécurité du compte connecté (données de la session, aucune valeur codée en dur). */
export function AccountSecurity() {
  const me = useMe();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);

  async function sendVerification() {
    setLoading(true);
    setError(null);
    const result = await apiFetch('/auth/email/verification', { method: 'POST' });
    setLoading(false);
    if (result.ok) setSent(true);
    else setError(result.error);
  }

  return (
    <section id="securite" className="rounded-xl border border-line bg-white p-5 shadow-card">
      <h2 className="text-base font-semibold text-navy">Sécurité du compte</h2>
      <ul className="mt-3 divide-y divide-line text-sm">
        <li className="flex items-center justify-between py-3">
          <span className="text-navy">Adresse e-mail ({me.user.email})</span>
          {me.user.emailVerified ? (
            <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
              Confirmée
            </span>
          ) : sent ? (
            <span className="text-muted">Lien envoyé</span>
          ) : (
            <Button variant="ghost" size="sm" onClick={sendVerification} loading={loading}>
              Confirmer mon adresse
            </Button>
          )}
        </li>
        <li className="flex items-center justify-between py-3">
          <span className="text-navy">Code de connexion par e-mail</span>
          {me.user.mfaEnabled ? (
            <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
              Demandé à chaque connexion
            </span>
          ) : (
            <span className="text-xs text-muted">Non demandé pour votre rôle</span>
          )}
        </li>
        <li className="flex items-center justify-between py-3">
          <span className="text-navy">Mot de passe</span>
          <Link href="/changer-mot-de-passe" className="text-primary hover:underline">
            Changer
          </Link>
        </li>
      </ul>
      {error && (
        <div className="mt-3">
          <Alert tone="error">{error.message}</Alert>
        </div>
      )}
    </section>
  );
}
