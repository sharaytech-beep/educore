'use client';

import type { CampusDto, DepartmentDto, PaginatedResult } from '@educore/validation';
import { useState, type FormEvent } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { ListToolbar, useListQuery } from './list-toolbar';
import { RowActions } from './row-actions';

/** Tous les campus actifs (choix d'un campus dans les formulaires). */
export function useCampusOptions() {
  const { data } = useApi<PaginatedResult<CampusDto>>('/campuses?pageSize=100&sort=name');
  return data?.data ?? [];
}

export function CampusesAndDepartments() {
  const [version, setVersion] = useState(0);
  return (
    <div className="space-y-6">
      <CampusSection onChange={() => setVersion((v) => v + 1)} />
      <DepartmentSection key={version} />
    </div>
  );
}

// ─── Campus ─────────────────────────────────────────────────────────────────

const emptyCampus = {
  code: '',
  name: '',
  addressLine: '',
  city: '',
  phone: '',
  email: '',
  managerName: '',
  isMain: false,
};

function CampusSection({ onChange }: { onChange: () => void }) {
  const canManage = useCan('institution.campus.manage');
  const list = useListQuery();
  const { data, error, loading, reload } = useApi<PaginatedResult<CampusDto>>(
    `/campuses?${list.query}`,
  );
  const [editing, setEditing] = useState<CampusDto | 'new' | null>(null);

  const done = () => {
    reload();
    onChange();
  };

  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold text-navy">Campus</h2>
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Rechercher un campus (nom, code, ville)…"
        includeArchived={list.includeArchived}
        onIncludeArchived={list.setIncludeArchived}
        actions={canManage && <Button onClick={() => setEditing('new')}>Nouveau campus</Button>}
      />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState title="Aucun campus">
          {canManage
            ? 'Créez le premier campus de l’établissement.'
            : 'Aucun campus n’a encore été créé.'}
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Code</th>
                  <th className="px-3 py-2 font-medium">Nom</th>
                  <th className="px-3 py-2 font-medium">Ville</th>
                  <th className="px-3 py-2 font-medium">Responsable</th>
                  <th className="px-3 py-2 text-right font-medium">Départements</th>
                  <th className="px-3 py-2 text-right font-medium">Salles</th>
                  {canManage && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.data.map((c) => (
                  <tr key={c.id} className={c.archivedAt ? 'text-muted' : ''}>
                    <td className="px-3 py-2 font-mono text-xs">{c.code}</td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{c.name}</span>{' '}
                      {c.isMain && <Badge tone="info">Principal</Badge>}{' '}
                      {c.archivedAt && <Badge>Archivé</Badge>}
                    </td>
                    <td className="px-3 py-2">{c.city ?? '—'}</td>
                    <td className="px-3 py-2">{c.managerName ?? '—'}</td>
                    <td className="px-3 py-2 text-right">{c.departmentCount}</td>
                    <td className="px-3 py-2 text-right">{c.roomCount}</td>
                    {canManage && (
                      <td className="px-3 py-2">
                        <RowActions
                          basePath="/campuses"
                          id={c.id}
                          label={c.name}
                          archived={c.archivedAt !== null}
                          onEdit={() => setEditing(c)}
                          onDone={done}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={data.meta} onPage={list.setPage} unit="campus" />
        </>
      )}
      <CampusDialog
        campus={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          done();
        }}
      />
    </Card>
  );
}

function CampusDialog({
  campus,
  onClose,
  onSaved,
}: {
  campus: CampusDto | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = campus === 'new';
  const initial =
    campus && campus !== 'new' ? { ...emptyCampus, ...nullsToEmpty(campus) } : emptyCampus;
  return (
    <Dialog
      open={campus !== null}
      onClose={onClose}
      title={isNew ? 'Nouveau campus' : 'Modifier le campus'}
      wide
    >
      {campus !== null && (
        <EntityForm
          key={isNew ? 'new' : campus.id}
          initial={initial}
          path={isNew ? '/campuses' : `/campuses/${campus.id}`}
          method={isNew ? 'POST' : 'PATCH'}
          onSaved={onSaved}
          onCancel={onClose}
          render={(form, set, error) => (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Code *"
                value={form.code}
                onChange={(e) => set('code', e.target.value)}
                error={fieldError(error, 'code')}
                hint="Ex. DKR"
              />
              <Field
                label="Nom *"
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
                error={fieldError(error, 'name')}
              />
              <Field
                label="Adresse"
                value={form.addressLine}
                onChange={(e) => set('addressLine', e.target.value)}
                error={fieldError(error, 'addressLine')}
              />
              <Field
                label="Ville"
                value={form.city}
                onChange={(e) => set('city', e.target.value)}
                error={fieldError(error, 'city')}
              />
              <Field
                label="Téléphone"
                type="tel"
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                error={fieldError(error, 'phone')}
              />
              <Field
                label="E-mail"
                type="email"
                value={form.email}
                onChange={(e) => set('email', e.target.value)}
                error={fieldError(error, 'email')}
              />
              <Field
                label="Responsable"
                value={form.managerName}
                onChange={(e) => set('managerName', e.target.value)}
                error={fieldError(error, 'managerName')}
              />
              <div className="flex items-end pb-2">
                <CheckboxField
                  label="Campus principal"
                  checked={form.isMain}
                  onChange={(v) => set('isMain', v)}
                />
              </div>
            </div>
          )}
        />
      )}
    </Dialog>
  );
}

// ─── Départements ───────────────────────────────────────────────────────────

const emptyDepartment = { campusId: '', code: '', name: '', headName: '' };

function DepartmentSection() {
  const canManage = useCan('institution.department.manage');
  const campuses = useCampusOptions();
  const [campusId, setCampusId] = useState('');
  const list = useListQuery({ campusId });
  const { data, error, loading, reload } = useApi<PaginatedResult<DepartmentDto>>(
    `/departments?${list.query}`,
  );
  const [editing, setEditing] = useState<DepartmentDto | 'new' | null>(null);

  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold text-navy">Départements</h2>
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Rechercher un département (nom, code, chef)…"
        includeArchived={list.includeArchived}
        onIncludeArchived={list.setIncludeArchived}
        actions={
          canManage && (
            <Button
              onClick={() => setEditing('new')}
              disabled={campuses.length === 0}
              title={campuses.length === 0 ? 'Créez d’abord un campus' : undefined}
            >
              Nouveau département
            </Button>
          )
        }
      >
        <div className="w-56">
          <SelectField
            label="Campus"
            value={campusId}
            onChange={(e) => {
              setCampusId(e.target.value);
              list.setPage(1);
            }}
          >
            <option value="">Tous les campus</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
      </ListToolbar>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState title="Aucun département">
          {campuses.length === 0
            ? 'Créez d’abord un campus.'
            : 'Aucun département pour ces critères.'}
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Code</th>
                  <th className="px-3 py-2 font-medium">Nom</th>
                  <th className="px-3 py-2 font-medium">Campus</th>
                  <th className="px-3 py-2 font-medium">Chef de département</th>
                  {canManage && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.data.map((d) => (
                  <tr key={d.id} className={d.archivedAt ? 'text-muted' : ''}>
                    <td className="px-3 py-2 font-mono text-xs">{d.code}</td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{d.name}</span>{' '}
                      {d.archivedAt && <Badge>Archivé</Badge>}
                    </td>
                    <td className="px-3 py-2">{d.campusName}</td>
                    <td className="px-3 py-2">{d.headName ?? '—'}</td>
                    {canManage && (
                      <td className="px-3 py-2">
                        <RowActions
                          basePath="/departments"
                          id={d.id}
                          label={d.name}
                          archived={d.archivedAt !== null}
                          onEdit={() => setEditing(d)}
                          onDone={reload}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={data.meta} onPage={list.setPage} unit="département(s)" />
        </>
      )}
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouveau département' : 'Modifier le département'}
      >
        {editing !== null && (
          <EntityForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={
              editing === 'new'
                ? { ...emptyDepartment, campusId: campusId || campuses[0]?.id || '' }
                : { ...emptyDepartment, ...nullsToEmpty(editing) }
            }
            path={editing === 'new' ? '/departments' : `/departments/${editing.id}`}
            method={editing === 'new' ? 'POST' : 'PATCH'}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
            render={(form, set, error) => (
              <div className="grid gap-4">
                <SelectField
                  label="Campus *"
                  value={form.campusId}
                  onChange={(e) => set('campusId', e.target.value)}
                  error={fieldError(error, 'campusId')}
                >
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </SelectField>
                <Field
                  label="Code *"
                  value={form.code}
                  onChange={(e) => set('code', e.target.value)}
                  error={fieldError(error, 'code')}
                  hint="Ex. INFO"
                />
                <Field
                  label="Nom *"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={fieldError(error, 'name')}
                />
                <Field
                  label="Chef de département"
                  value={form.headName}
                  onChange={(e) => set('headName', e.target.value)}
                  error={fieldError(error, 'headName')}
                />
              </div>
            )}
          />
        )}
      </Dialog>
    </Card>
  );
}

// ─── Formulaire générique ───────────────────────────────────────────────────

export function nullsToEmpty<T extends object>(
  row: T,
): { [K in keyof T]: T[K] extends null ? string : Exclude<T[K], null> } {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v === null ? '' : v])) as never;
}

/**
 * Formulaire envoyé tel quel à l'API (POST ou PATCH) ; les erreurs de champ renvoyées par l'API
 * (validation Zod partagée) s'affichent sous chaque champ.
 */
export function EntityForm<T extends Record<string, string | number | boolean>>({
  initial,
  path,
  method,
  onSaved,
  onCancel,
  render,
  transform,
}: {
  initial: T;
  path: string;
  method: 'POST' | 'PATCH' | 'PUT';
  onSaved: (data: unknown) => void;
  onCancel: () => void;
  render: (
    form: T,
    set: <K extends keyof T>(key: K, value: T[K]) => void,
    error: ApiError | null,
  ) => React.ReactNode;
  transform?: (form: T) => Record<string, unknown>;
}) {
  const [form, setForm] = useState<T>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const keys = Object.keys(emptyKeys(initial));
    const body = transform ? transform(form) : Object.fromEntries(keys.map((k) => [k, form[k]]));
    const result = await apiFetch(path, { method, body });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <fieldset disabled={saving}>
        {render(form, (key, value) => setForm((f) => ({ ...f, [key]: value })), error)}
      </fieldset>
      {error && (
        <Alert tone="error">
          {error.details ? 'Corrigez les champs signalés.' : error.message}
        </Alert>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Annuler
        </Button>
        <Button type="submit" loading={saving}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}

/** Champs envoyés à l'API : ceux du formulaire initial, sans les champs calculés (id, compteurs…). */
function emptyKeys<T extends object>(initial: T): T {
  const ignored = new Set(['id', 'archivedAt', 'departmentCount', 'roomCount', 'campusName']);
  return Object.fromEntries(Object.entries(initial).filter(([k]) => !ignored.has(k))) as T;
}
