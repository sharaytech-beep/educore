'use client';

import type { InstitutionModuleDto } from '@educore/validation';
import { Blocks, Wrench } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/**
 * Modules de l'établissement (PRD §6.4) : activer ou désactiver un module. Désactiver ne supprime aucune donnée ;
 * le module disparaît du menu et son API est fermée. L'API vérifie les dépendances.
 */
export function Modules() {
  const canToggle = useCan('institution.module.toggle');
  const { data, error, loading, reload } = useApi<InstitutionModuleDto[]>('/institution/modules');
  const [pending, setPending] = useState<InstitutionModuleDto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  const names = new Map(data.map((m) => [m.code, m.name]));
  const enabledCount = data.filter((m) => m.enabled).length;

  async function apply(module: InstitutionModuleDto, enabled: boolean) {
    setBusy(module.code);
    const result = await apiFetch<InstitutionModuleDto>(`/institution/modules/${module.code}`, {
      method: 'PATCH',
      body: { enabled },
    });
    setBusy(null);
    setPending(null);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success(`${module.name} ${enabled ? 'activé' : 'désactivé'}.`);
    reload();
    router.refresh();
  }

  return (
    <Card
      title="Modules"
      description={`${enabledCount} module(s) activé(s) sur ${data.length}. Désactiver un module le retire du menu sans supprimer ses données.`}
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
                {m.status === 'maintenance' ? (
                  <Badge tone="warning">En maintenance</Badge>
                ) : m.enabled ? (
                  <Badge tone="success">Activé</Badge>
                ) : (
                  <Badge>Désactivé</Badge>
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
              checked={m.enabled}
              label={`${m.enabled ? 'Désactiver' : 'Activer'} ${m.name}`}
              disabled={!canToggle || busy !== null}
              onChange={(enabled) => (enabled ? void apply(m, true) : setPending(m))}
            />
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={pending !== null}
        title={`Désactiver « ${pending?.name ?? ''} »`}
        message="Le module disparaîtra du menu et ses écrans ne seront plus accessibles. Ses données sont conservées : vous pourrez le réactiver à tout moment."
        confirmLabel="Désactiver"
        danger
        loading={busy !== null}
        onConfirm={() => pending && void apply(pending, false)}
        onClose={() => setPending(null)}
      />
    </Card>
  );
}
