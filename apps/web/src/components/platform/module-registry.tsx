'use client';

import type { PlatformModuleDto } from '@educore/validation';
import { Blocks, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/**
 * Registre des modules (PRD §6.4) : version, dépendances, mise en maintenance pour tous les établissements.
 * La maintenance ferme le module sans toucher à ses données.
 */
export function ModuleRegistry() {
  const { data, error, loading, reload } = useApi<PlatformModuleDto[]>('/platform/modules');
  const [pending, setPending] = useState<PlatformModuleDto | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const names = new Map(data.map((m) => [m.code, m.name]));

  async function apply(m: PlatformModuleDto, status: 'available' | 'maintenance') {
    setBusy(true);
    const result = await apiFetch(`/platform/modules/${m.code}`, {
      method: 'PATCH',
      body: { status },
    });
    setBusy(false);
    setPending(null);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success(
      status === 'maintenance'
        ? `${m.name} mis en maintenance.`
        : `${m.name} de nouveau disponible.`,
    );
    reload();
  }

  return (
    <Card
      title="Registre des modules"
      description="Un module en maintenance est fermé dans tous les établissements ; ses données restent intactes."
    >
      <ul className="divide-y divide-line">
        {data.map((m) => (
          <li key={m.code} className="flex items-start gap-4 py-3.5">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
              {m.status === 'maintenance' ? (
                <Wrench className="size-4" />
              ) : (
                <Blocks className="size-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-navy">{m.name}</p>
                <span className="font-mono text-xs text-muted">
                  {m.code} · v{m.version}
                </span>
                {m.status === 'maintenance' ? (
                  <Badge tone="warning">En maintenance</Badge>
                ) : (
                  <Badge tone="success">Disponible</Badge>
                )}
              </div>
              <p className="text-sm text-muted">{m.description}</p>
              {m.dependencies.length > 0 && (
                <p className="mt-0.5 text-xs text-muted">
                  Nécessite : {m.dependencies.map((d) => names.get(d) ?? d).join(', ')}
                </p>
              )}
            </div>
            <Switch
              checked={m.status === 'available'}
              label={
                m.status === 'available' ? `Mettre ${m.name} en maintenance` : `Rouvrir ${m.name}`
              }
              disabled={busy}
              onChange={(on) => (on ? void apply(m, 'available') : setPending(m))}
            />
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={pending !== null}
        title={`Mettre « ${pending?.name ?? ''} » en maintenance`}
        message="Le module sera fermé dans tous les établissements jusqu’à sa réouverture. Aucune donnée n’est supprimée."
        confirmLabel="Mettre en maintenance"
        danger
        loading={busy}
        onConfirm={() => pending && void apply(pending, 'maintenance')}
        onClose={() => setPending(null)}
      />
    </Card>
  );
}
