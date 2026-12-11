'use client';

import type { MySessionDto } from '@educore/validation';
import { Laptop, LogOut } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { device } from '@/lib/device';
import { useApi } from '@/lib/use-api';

/** Mes sessions ouvertes, sur tous les appareils : fermer un appareil, ou tous sauf celui-ci. */
export function MySessions() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<MySessionDto[]>('/auth/sessions');
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<ApiError | null>(null);

  async function run(path: string, method: 'DELETE' | 'POST', message: string) {
    setBusy(true);
    setActionError(null);
    const result = await apiFetch(path, { method });
    setBusy(false);
    if (!result.ok) {
      setActionError(result.error);
      return false;
    }
    toast.success(message);
    reload();
    return true;
  }

  const others = (data ?? []).filter((s) => !s.current).length;

  return (
    <Card
      title="Mes sessions"
      description="Appareils connectés à votre compte. Fermez une session que vous ne reconnaissez pas, puis changez votre mot de passe."
      actions={
        others > 0 && (
          <Button
            size="sm"
            variant="secondary"
            icon={<LogOut className="size-3.5" />}
            onClick={() => setConfirmAll(true)}
          >
            Fermer les autres sessions
          </Button>
        )
      }
    >
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (
        <div className="space-y-3">
          {actionError && <Alert tone="error">{actionError.message}</Alert>}
          <ul className="divide-y divide-line">
            {(data ?? []).map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3 text-sm">
                <Laptop className="size-5 shrink-0 text-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-navy">
                    {device(s.userAgent)} {s.current && <Badge tone="info">Cet appareil</Badge>}
                  </p>
                  <p className="text-xs text-muted">
                    {s.ip ?? 'IP inconnue'}
                    {s.institutionName ? ` · ${s.institutionName}` : ''} · active{' '}
                    <DateDisplay value={s.lastSeenAt} withTime /> · ouverte{' '}
                    <DateDisplay value={s.createdAt} withTime />
                  </p>
                </div>
                {!s.current && (
                  <Button
                    size="sm"
                    variant="subtle"
                    disabled={busy}
                    onClick={() => void run(`/auth/sessions/${s.id}`, 'DELETE', 'Session fermée.')}
                  >
                    Fermer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ConfirmDialog
        open={confirmAll}
        title="Fermer les autres sessions"
        message={`Les ${others} autre(s) appareil(s) seront déconnectés immédiatement. Cet appareil reste connecté.`}
        confirmLabel="Fermer les sessions"
        loading={busy}
        onConfirm={() => {
          void run('/auth/sessions/revoke-others', 'POST', 'Autres sessions fermées.').then(
            (ok) => ok && setConfirmAll(false),
          );
        }}
        onClose={() => setConfirmAll(false)}
      />
    </Card>
  );
}
