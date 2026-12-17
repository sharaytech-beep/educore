'use client';

import type { HrPositionDto, LeaveTypeDto, PublicHolidayDto } from '@educore/validation';
import { CalendarPlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useModule } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDate } from './common';

/**
 * Réglages RH : postes, types de congé (droits annuels), jours fériés de l'année. Les jours fériés ne servent
 * qu'au décompte des congés : sans les congés, il ne reste que les postes.
 */
export function HrSettings() {
  const leave = useModule('hr_leave');
  if (!leave) return <Positions />;
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <Positions />
        <Holidays />
      </div>
      <LeaveTypes />
    </div>
  );
}

function Positions() {
  const { data, error, loading, reload } = useApi<HrPositionDto[]>('/hr/positions');
  const [editing, setEditing] = useState<HrPositionDto | 'new' | null>(null);
  return (
    <Card
      title="Postes"
      description="Intitulés des postes du personnel."
      actions={
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
          Nouveau poste
        </Button>
      }
    >
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data?.length === 0 ? (
        <EmptyState title="Aucun poste">
          Ex. Comptable, Enseignant permanent, Agent d’accueil.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {data?.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div>
                <p className={p.archived ? 'text-muted line-through' : 'font-medium text-navy'}>
                  {p.title}
                </p>
                <p className="text-xs text-muted">
                  {p.employees} employé(s){p.departmentName ? ` · ${p.departmentName}` : ''}
                </p>
              </div>
              <Button
                variant="subtle"
                size="sm"
                onClick={() => setEditing(p)}
                aria-label={`Modifier ${p.title}`}
              >
                <Pencil className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <PositionDialog
          position={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </Card>
  );
}

function PositionDialog({
  position,
  onClose,
  onSaved,
}: {
  position: HrPositionDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(position?.title ?? '');
  const [description, setDescription] = useState(position?.description ?? '');
  const [archived, setArchived] = useState(position?.archived ?? false);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await apiFetch(position ? `/hr/positions/${position.id}` : '/hr/positions', {
      method: position ? 'PUT' : 'POST',
      body: {
        title,
        description: description.trim() || null,
        departmentId: position?.departmentId ?? null,
        ...(position ? { archived } : {}),
      },
    });
    setSaving(false);
    if (result.ok) onSaved();
    else setError(result.error);
  }

  return (
    <Dialog open onClose={onClose} title={position ? 'Modifier le poste' : 'Nouveau poste'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field
          label="Intitulé"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={fieldError(error, 'title')}
        />
        <Field
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        {position && (
          <CheckboxField
            label="Poste archivé (n’est plus proposé)"
            checked={archived}
            onChange={setArchived}
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Holidays() {
  const toast = useToast();
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, error, loading, reload, mutate } = useApi<PublicHolidayDto[]>(
    `/hr/holidays?year=${year}`,
  );
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await apiFetch('/hr/holidays', { body: { date, name } });
    setBusy(false);
    if (result.ok) {
      setDate('');
      setName('');
      reload();
    } else toast.error(result.error.message);
  }

  async function prefill() {
    setBusy(true);
    const result = await apiFetch<PublicHolidayDto[]>('/hr/holidays/prefill', { body: { year } });
    setBusy(false);
    if (result.ok) mutate(result.data);
    else toast.error(result.error.message);
  }

  async function remove(id: string) {
    const result = await apiFetch(`/hr/holidays/${id}`, { method: 'DELETE' });
    if (result.ok) reload();
    else toast.error(result.error.message);
  }

  return (
    <Card
      title="Jours fériés"
      description="Non décomptés des congés. Les fêtes religieuses (Tabaski, Korité, Maouloud…) se saisissent chaque année."
      actions={
        <div className="flex items-center gap-1">
          <Button
            variant="subtle"
            size="sm"
            onClick={() => setYear((y) => y - 1)}
            aria-label="Année précédente"
          >
            ‹
          </Button>
          <span className="text-sm font-semibold text-navy tabular-nums">{year}</span>
          <Button
            variant="subtle"
            size="sm"
            onClick={() => setYear((y) => y + 1)}
            aria-label="Année suivante"
          >
            ›
          </Button>
        </div>
      }
    >
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (
        <div className="space-y-4">
          {data?.length === 0 ? (
            <EmptyState
              title={`Aucun jour férié pour ${year}`}
              icon={<CalendarPlus className="size-5" />}
              action={
                <Button size="sm" variant="secondary" loading={busy} onClick={() => void prefill()}>
                  Ajouter les fêtes à date fixe
                </Button>
              }
            >
              1er janvier, 4 avril, 1er mai, 15 août, 1er novembre, 25 décembre.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {data?.map((h) => (
                <li key={h.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    <span className="tabular-nums text-muted">{frDate(h.date)}</span>
                    <span className="ml-3 font-medium text-navy">{h.name}</span>
                  </span>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => void remove(h.id)}
                    aria-label={`Retirer ${h.name}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={add} className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <Field
                label="Date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="min-w-40 flex-1">
              <Field
                label="Fête"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex. Tabaski"
              />
            </div>
            <Button
              type="submit"
              variant="secondary"
              loading={busy}
              disabled={!date || !name.trim()}
            >
              Ajouter
            </Button>
          </form>
        </div>
      )}
    </Card>
  );
}

function LeaveTypes() {
  const { data, error, loading, reload } = useApi<LeaveTypeDto[]>('/hr/leave-types');
  const [editing, setEditing] = useState<LeaveTypeDto | 'new' | null>(null);
  return (
    <Card
      title="Types de congé"
      description="Droit annuel en jours ouvrés ; vide : non décompté (maladie, sans solde…)."
      actions={
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
          Nouveau type
        </Button>
      }
    >
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Type</Th>
              <Th align="right">Droit annuel</Th>
              <Th>Rémunéré</Th>
              <Th>Justificatif</Th>
              <Th />
            </tr>
          </THead>
          <tbody>
            {data?.map((t) => (
              <Tr key={t.id} muted={t.archived}>
                <Td>
                  <p className="font-medium text-navy">{t.name}</p>
                  <p className="text-xs text-muted">{t.code}</p>
                </Td>
                <Td align="right" className="tabular-nums">
                  {t.annualDays === null ? 'Non décompté' : `${t.annualDays} j`}
                </Td>
                <Td>
                  {t.paid ? <Badge tone="success">Oui</Badge> : <Badge tone="neutral">Non</Badge>}
                </Td>
                <Td>{t.requiresDocument ? 'Obligatoire' : '—'}</Td>
                <Td align="right">
                  {t.archived && <Badge tone="neutral">Archivé</Badge>}
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => setEditing(t)}
                    aria-label={`Modifier ${t.name}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && (
        <LeaveTypeDialog
          type={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </Card>
  );
}

function LeaveTypeDialog({
  type,
  onClose,
  onSaved,
}: {
  type: LeaveTypeDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    code: type?.code ?? '',
    name: type?.name ?? '',
    annualDays: type?.annualDays?.toString() ?? '',
    paid: type?.paid ?? true,
    requiresDocument: type?.requiresDocument ?? false,
    archived: type?.archived ?? false,
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await apiFetch(type ? `/hr/leave-types/${type.id}` : '/hr/leave-types', {
      method: type ? 'PUT' : 'POST',
      body: {
        code: form.code,
        name: form.name,
        annualDays: form.annualDays === '' ? null : Number(form.annualDays),
        paid: form.paid,
        requiresDocument: form.requiresDocument,
        ...(type ? { archived: form.archived } : {}),
      },
    });
    setSaving(false);
    if (result.ok) onSaved();
    else setError(result.error);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={type ? 'Modifier le type de congé' : 'Nouveau type de congé'}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Code"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            error={fieldError(error, 'code')}
          />
          <Field
            label="Droit annuel (jours ouvrés)"
            inputMode="numeric"
            value={form.annualDays}
            onChange={(e) =>
              setForm((f) => ({ ...f, annualDays: e.target.value.replace(/\D/g, '') }))
            }
            hint="Vide : non décompté."
            error={fieldError(error, 'annualDays')}
          />
        </div>
        <Field
          label="Intitulé"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          error={fieldError(error, 'name')}
        />
        <CheckboxField
          label="Congé rémunéré"
          checked={form.paid}
          onChange={(paid) => setForm((f) => ({ ...f, paid }))}
        />
        <CheckboxField
          label="Justificatif obligatoire"
          checked={form.requiresDocument}
          onChange={(requiresDocument) => setForm((f) => ({ ...f, requiresDocument }))}
        />
        {type && (
          <CheckboxField
            label="Archivé (n’est plus proposé aux employés)"
            checked={form.archived}
            onChange={(archived) => setForm((f) => ({ ...f, archived }))}
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
