'use client';

import type { PermissionGroup, RoleDetail } from '@educore/validation';
import { Lock, Save, Trash2, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useCan, useMe } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { CheckboxField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

/**
 * Fiche d'un rôle : identité et matrice des permissions groupées par module (cases à cocher).
 * L'API refuse toute escalade ; l'écran grise ce que l'utilisateur ne peut pas accorder.
 */
export function RoleEditor({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const me = useMe();
  const canManage = useCan('roles.role.manage');
  const canAssignAll = useCan('roles.assignment.manage');
  const role = useApi<RoleDetail>(`/roles/${id}`);
  const catalog = useApi<PermissionGroup[]>('/roles/catalog');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isSensitive, setIsSensitive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!role.data) return;
    setSelected(new Set(role.data.permissions));
    setName(role.data.name);
    setDescription(role.data.description ?? '');
    setIsSensitive(role.data.isSensitive);
  }, [role.data]);

  const mine = useMemo(() => new Set(me.permissions), [me.permissions]);

  if ((role.loading && !role.data) || (catalog.loading && !catalog.data)) return <Loading />;
  if (role.error && !role.data)
    return <LoadError message={role.error.message} onRetry={role.reload} />;
  if (!role.data || !catalog.data) return null;
  const r = role.data;
  const editable = canManage && !r.locked;
  const original = new Set(r.permissions);
  const dirtyPermissions =
    selected.size !== original.size || [...selected].some((c) => !original.has(c));
  const dirtyInfo =
    name !== r.name || description !== (r.description ?? '') || isSensitive !== r.isSensitive;

  /** Accordable : déjà présente, ou détenue, ou l'utilisateur a roles.assignment.manage. */
  const grantable = (code: string) => original.has(code) || canAssignAll || mine.has(code);

  function toggle(code: string) {
    const next = new Set(selected);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    setSelected(next);
  }

  function toggleGroup(group: PermissionGroup, on: boolean) {
    const next = new Set(selected);
    for (const p of group.permissions) {
      if (on && grantable(p.code)) next.add(p.code);
      if (!on) next.delete(p.code);
    }
    setSelected(next);
  }

  async function save() {
    setSaving(true);
    setError(null);
    if (dirtyInfo) {
      const result = await apiFetch(`/roles/${id}`, {
        method: 'PATCH',
        body: { ...(r.isSystem ? {} : { name }), description: description || null, isSensitive },
      });
      if (!result.ok) {
        setSaving(false);
        return setError(result.error.message);
      }
    }
    if (dirtyPermissions) {
      const result = await apiFetch(`/roles/${id}/permissions`, {
        method: 'PUT',
        body: { permissions: [...selected] },
      });
      if (!result.ok) {
        setSaving(false);
        return setError(result.error.message);
      }
    }
    setSaving(false);
    toast.success(
      'Rôle enregistré. Les droits s’appliquent dès la prochaine action des titulaires.',
    );
    role.reload();
  }

  async function remove() {
    setSaving(true);
    const result = await apiFetch(`/roles/${id}`, { method: 'DELETE' });
    setSaving(false);
    if (!result.ok) {
      setDeleting(false);
      return setError(result.error.message);
    }
    toast.success('Rôle supprimé.');
    router.push('/utilisateurs/roles');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={r.name}
        description={`${r.memberCount} membre(s) · ${selected.size} permission(s)`}
        breadcrumbs={[
          { label: 'Administration' },
          { label: 'Rôles et permissions', href: '/utilisateurs/roles' },
          { label: r.name },
        ]}
        actions={
          editable || (canManage && dirtyInfo) ? (
            <>
              {!r.isSystem && canManage && (
                <Button
                  variant="subtle"
                  icon={<Trash2 className="size-4" />}
                  onClick={() => setDeleting(true)}
                >
                  Supprimer
                </Button>
              )}
              <Button
                variant="secondary"
                icon={<Undo2 className="size-4" />}
                disabled={!dirtyPermissions && !dirtyInfo}
                onClick={() => {
                  setSelected(new Set(r.permissions));
                  setName(r.name);
                  setDescription(r.description ?? '');
                  setIsSensitive(r.isSensitive);
                }}
              >
                Annuler
              </Button>
              <Button
                icon={<Save className="size-4" />}
                loading={saving}
                disabled={!dirtyPermissions && !dirtyInfo}
                onClick={() => void save()}
              >
                Enregistrer
              </Button>
            </>
          ) : null
        }
      />

      {r.locked && (
        <Alert tone="info">
          <Lock className="mr-1 inline size-4" /> Les permissions du directeur général sont
          verrouillées : il garde toujours l’administration complète de l’établissement.
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      <Card title="Identité du rôle">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Nom"
            value={name}
            disabled={!canManage || r.isSystem}
            hint={r.isSystem ? 'Le nom d’un rôle par défaut ne se modifie pas.' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          <Field
            label="Description"
            value={description}
            disabled={!canManage}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="mt-4">
          <CheckboxField
            label="Rôle sensible : double authentification obligatoire pour ses titulaires"
            checked={isSensitive}
            disabled={!canManage || r.locked}
            onChange={setIsSensitive}
          />
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {catalog.data.map((group) => {
          const count = group.permissions.filter((p) => selected.has(p.code)).length;
          const all = count === group.permissions.length;
          return (
            <Card key={group.module} className={cn(group.disabled && 'opacity-70')}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-navy">{group.label}</h3>
                  {group.disabled && <Badge>Module désactivé</Badge>}
                </div>
                <span className="flex items-center gap-3 text-xs text-muted">
                  {count}/{group.permissions.length}
                  {editable && (
                    <button
                      type="button"
                      className="font-medium text-primary hover:underline"
                      onClick={() => toggleGroup(group, !all)}
                    >
                      {all ? 'Tout retirer' : 'Tout cocher'}
                    </button>
                  )}
                </span>
              </div>
              <ul className="space-y-1.5">
                {group.permissions.map((p) => {
                  const allowed = grantable(p.code);
                  return (
                    <li key={p.code}>
                      <label
                        className={cn(
                          'flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1 text-sm hover:bg-surface',
                          (!editable || (!allowed && !selected.has(p.code))) &&
                            'cursor-not-allowed',
                        )}
                        title={
                          !allowed
                            ? 'Vous ne détenez pas cette permission : vous ne pouvez pas l’accorder.'
                            : p.code
                        }
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 accent-[var(--color-primary)]"
                          checked={selected.has(p.code)}
                          disabled={!editable || (!allowed && !selected.has(p.code))}
                          onChange={() => toggle(p.code)}
                        />
                        <span className={cn('text-navy', !allowed && 'text-muted')}>{p.label}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
      </div>

      <ConfirmDialog
        open={deleting}
        title="Supprimer le rôle"
        message={`Le rôle « ${r.name} » sera supprimé. Il doit n’être attribué à personne.`}
        confirmLabel="Supprimer"
        danger
        loading={saving}
        onConfirm={() => void remove()}
        onClose={() => setDeleting(false)}
      />
    </div>
  );
}
