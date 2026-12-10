'use client';

import type { InstitutionAccess } from '@educore/validation';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { apiFetch, type ApiError } from '@/lib/api-client';

export function InstitutionPicker({
  institutions,
  activeId,
}: {
  institutions: InstitutionAccess[];
  activeId: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  async function choose(id: string) {
    setPending(id);
    setError(null);
    const result = await apiFetch('/auth/institution', { body: { institutionId: id } });
    if (!result.ok) {
      setError(result.error);
      setPending(null);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  if (institutions.length === 0) {
    return <Alert tone="info">Vous n’êtes rattaché(e) à aucun établissement pour le moment.</Alert>;
  }

  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error.message}</Alert>}
      <ul className="space-y-2">
        {institutions.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              onClick={() => choose(i.id)}
              disabled={pending !== null}
              className="flex w-full items-center justify-between rounded-md px-4 py-3 text-left ring-1 ring-border hover:bg-primary-light disabled:opacity-60"
            >
              <span>
                <span className="block font-medium text-navy">{i.name}</span>
                {i.access === 'exceptional' && (
                  <span className="block text-xs text-warning">
                    Accès exceptionnel en lecture seule
                    {i.expiresAt
                      ? ` jusqu’à ${new Date(i.expiresAt).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Dakar', hour: '2-digit', minute: '2-digit' })}`
                      : ''}
                  </span>
                )}
              </span>
              <span className="text-sm text-primary">
                {pending === i.id ? 'Ouverture…' : i.id === activeId ? 'Actif' : 'Choisir'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
