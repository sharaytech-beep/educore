'use client';

import type { RoleDetail, RoleDto, RoleTemplateDto } from '@educore/validation';
import { Lock, Plus, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Rôles de l'établissement : rôles par défaut et rôles personnalisés (créés à partir d'un modèle ou de zéro). */
export function RolesList() {
  const canManage = useCan('roles.role.manage');
  const { data, error, loading, reload } = useApi<RoleDto[]>('/roles');
  const [creating, setCreating] = useState(false);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  return (
    <Card
      title="Rôles et permissions"
      description="Les rôles par défaut ne se suppriment pas ; vous pouvez ajuster leurs permissions ou créer vos propres rôles."
      actions={
        canManage && (
          <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            Nouveau rôle
          </Button>
        )
      }
    >
      <Table>
        <THead>
          <tr>
            <Th>Rôle</Th>
            <Th>Type</Th>
            <Th align="right">Membres</Th>
            <Th align="right">Permissions</Th>
          </tr>
        </THead>
        <tbody>
          {data.map((r) => (
            <Tr key={r.id}>
              <Td>
                <Link
                  href={`/utilisateurs/roles/${r.id}`}
                  className="font-medium text-navy hover:text-primary"
                >
                  {r.name}
                </Link>
                {r.description && <span className="block text-xs text-muted">{r.description}</span>}
              </Td>
              <Td>
                <span className="flex flex-wrap gap-1">
                  {r.isSystem ? <Badge>Par défaut</Badge> : <Badge tone="info">Personnalisé</Badge>}
                  {r.isSensitive && (
                    <Badge tone="warning">
                      <ShieldCheck className="mr-1 size-3" /> Double auth.
                    </Badge>
                  )}
                  {r.locked && (
                    <Badge>
                      <Lock className="mr-1 size-3" /> Verrouillé
                    </Badge>
                  )}
                </span>
              </Td>
              <Td align="right" className="tabular-nums">
                {r.memberCount}
              </Td>
              <Td align="right" className="tabular-nums">
                {r.permissionCount}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      <CreateRoleDialog open={creating} onClose={() => setCreating(false)} />
    </Card>
  );
}

function CreateRoleDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const templates = useApi<RoleTemplateDto[]>(open ? '/roles/templates' : null);
  const [template, setTemplate] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isSensitive, setIsSensitive] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  function pick(key: string) {
    setTemplate(key);
    const t = templates.data?.find((x) => x.key === key);
    if (t) {
      setName(t.name);
      setDescription(t.description);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const permissions = templates.data?.find((t) => t.key === template)?.permissions ?? [];
    const result = await apiFetch<RoleDetail>('/roles', {
      body: { name, description: description || null, isSensitive, permissions },
    });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    toast.success(`Rôle « ${result.data.name} » créé. Ajustez ses permissions.`);
    onClose();
    router.push(`/utilisateurs/roles/${result.data.id}`);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Nouveau rôle">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <SelectField
          label="Partir d’un modèle"
          value={template}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Rôle vide</option>
          {templates.data?.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </SelectField>
        <Field
          label="Nom *"
          value={name}
          error={fieldError(error, 'name')}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label="Description"
          value={description}
          error={fieldError(error, 'description')}
          onChange={(e) => setDescription(e.target.value)}
        />
        <CheckboxField
          label="Rôle sensible : double authentification obligatoire pour ses titulaires"
          checked={isSensitive}
          onChange={setIsSensitive}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Créer le rôle
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
