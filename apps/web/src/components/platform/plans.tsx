'use client';

import type { PlanDto, PlatformModuleDto } from '@educore/validation';
import { Package, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { CheckboxField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Offres (Starter, Pro, Enterprise…) : modules inclus et limites appliquées côté serveur. */
export function PlatformPlans() {
  const plans = useApi<PlanDto[]>('/platform/plans');
  const modules = useApi<PlatformModuleDto[]>('/platform/modules');
  const [editing, setEditing] = useState<PlanDto | 'new' | null>(null);

  if ((plans.loading && !plans.data) || (modules.loading && !modules.data)) return <Loading />;
  if (plans.error && !plans.data)
    return <LoadError message={plans.error.message} onRetry={plans.reload} />;
  if (modules.error && !modules.data)
    return <LoadError message={modules.error.message} onRetry={modules.reload} />;
  if (!plans.data || !modules.data) return null;

  const names = new Map(modules.data.map((m) => [m.code, m.name]));
  const limit = (n: number | null, unit = '') =>
    n === null ? 'illimité' : `${n.toLocaleString('fr-SN')}${unit}`;

  return (
    <Card
      title="Offres"
      description="Un établissement sans abonnement n’a aucune limite. Une offre retirée reste sur les abonnements en cours."
      actions={
        <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
          Nouvelle offre
        </Button>
      }
    >
      {plans.data.length === 0 ? (
        <EmptyState title="Aucune offre" icon={<Package className="size-5" />}>
          Créez par exemple Starter, Pro et Enterprise.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {plans.data.map((p) => (
            <article key={p.id} className="flex flex-col rounded-xl border border-line p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-navy">{p.name}</h3>
                  <p className="font-mono text-xs text-muted">{p.code}</p>
                </div>
                {p.isActive ? <Badge tone="success">Proposée</Badge> : <Badge>Retirée</Badge>}
              </div>
              {p.description && <p className="mt-2 text-sm text-muted">{p.description}</p>}
              <p className="mt-3 text-sm text-navy">
                {p.monthlyPrice !== null ? <MoneyDisplay amount={p.monthlyPrice} /> : '—'} / mois ·{' '}
                {p.yearlyPrice !== null ? <MoneyDisplay amount={p.yearlyPrice} /> : '—'} / an
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">Étudiants</dt>
                <dd className="tabular-nums">{limit(p.maxStudents)}</dd>
                <dt className="text-muted">Campus</dt>
                <dd className="tabular-nums">{limit(p.maxCampuses)}</dd>
                <dt className="text-muted">Utilisateurs</dt>
                <dd className="tabular-nums">{limit(p.maxUsers)}</dd>
                <dt className="text-muted">Stockage</dt>
                <dd className="tabular-nums">{limit(p.maxStorageMb, ' Mo')}</dd>
              </dl>
              <p className="mt-3 text-xs text-muted">
                {p.modules.length} module(s) : {p.modules.map((c) => names.get(c) ?? c).join(', ')}
              </p>
              <div className="mt-auto flex items-center justify-between pt-4">
                <span className="text-xs text-muted">{p.subscriptions} abonnement(s) en cours</span>
                <Button variant="secondary" size="sm" onClick={() => setEditing(p)}>
                  Modifier
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      <PlanDialog
        key={editing === null ? 'closed' : editing === 'new' ? 'new' : editing.id}
        plan={editing}
        modules={modules.data}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          plans.reload();
        }}
      />
    </Card>
  );
}

const str = (n: number | null) => (n === null ? '' : String(n));
const num = (s: string) => (s.trim() === '' ? null : s.replace(/\s/g, ''));

function PlanDialog({
  plan,
  modules,
  onClose,
  onSaved,
}: {
  plan: PlanDto | 'new' | null;
  modules: PlatformModuleDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const existing = plan && plan !== 'new' ? plan : null;
  const [form, setForm] = useState({
    code: existing?.code ?? '',
    name: existing?.name ?? '',
    description: existing?.description ?? '',
    monthlyPrice: str(existing?.monthlyPrice ?? null),
    yearlyPrice: str(existing?.yearlyPrice ?? null),
    maxStudents: str(existing?.maxStudents ?? null),
    maxCampuses: str(existing?.maxCampuses ?? null),
    maxUsers: str(existing?.maxUsers ?? null),
    maxStorageMb: str(existing?.maxStorageMb ?? null),
  });
  const [selected, setSelected] = useState<string[]>(existing?.modules ?? []);
  const [isActive, setIsActive] = useState(existing?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const toast = useToast();
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      code: form.code,
      name: form.name,
      description: form.description || null,
      monthlyPrice: num(form.monthlyPrice),
      yearlyPrice: num(form.yearlyPrice),
      maxStudents: num(form.maxStudents),
      maxCampuses: num(form.maxCampuses),
      maxUsers: num(form.maxUsers),
      maxStorageMb: num(form.maxStorageMb),
      modules: selected,
      isActive,
    };
    const result = existing
      ? await apiFetch(`/platform/plans/${existing.id}`, { method: 'PUT', body })
      : await apiFetch('/platform/plans', { body });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(existing ? 'Offre modifiée.' : 'Offre créée.');
    onSaved();
  }

  const selectedSet = new Set(selected);
  // Un module coché sans ses dépendances serait inutilisable : on le signale avant l'envoi.
  const missing = modules
    .filter((m) => selectedSet.has(m.code))
    .flatMap((m) => m.dependencies.filter((d) => !selectedSet.has(d)));
  const names = new Map(modules.map((m) => [m.code, m.name]));

  return (
    <Dialog
      open={plan !== null}
      onClose={onClose}
      title={existing ? `Modifier l’offre ${existing.name}` : 'Nouvelle offre'}
      wide
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset disabled={saving} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Code *"
              value={form.code}
              onChange={(e) => set('code', e.target.value)}
              error={fieldError(error, 'code')}
              hint="Ex. starter"
            />
            <Field
              label="Nom *"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              error={fieldError(error, 'name')}
            />
          </div>
          <Field
            label="Description"
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Prix mensuel (FCFA)"
              inputMode="numeric"
              value={form.monthlyPrice}
              onChange={(e) => set('monthlyPrice', e.target.value)}
              error={fieldError(error, 'monthlyPrice')}
            />
            <Field
              label="Prix annuel (FCFA)"
              inputMode="numeric"
              value={form.yearlyPrice}
              onChange={(e) => set('yearlyPrice', e.target.value)}
              error={fieldError(error, 'yearlyPrice')}
            />
          </div>
          <p className="text-sm text-muted">Limites : laissez vide pour « illimité ».</p>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field
              label="Étudiants"
              inputMode="numeric"
              value={form.maxStudents}
              onChange={(e) => set('maxStudents', e.target.value)}
              error={fieldError(error, 'maxStudents')}
            />
            <Field
              label="Campus"
              inputMode="numeric"
              value={form.maxCampuses}
              onChange={(e) => set('maxCampuses', e.target.value)}
              error={fieldError(error, 'maxCampuses')}
            />
            <Field
              label="Utilisateurs"
              inputMode="numeric"
              value={form.maxUsers}
              onChange={(e) => set('maxUsers', e.target.value)}
              error={fieldError(error, 'maxUsers')}
            />
            <Field
              label="Stockage (Mo)"
              inputMode="numeric"
              value={form.maxStorageMb}
              onChange={(e) => set('maxStorageMb', e.target.value)}
              error={fieldError(error, 'maxStorageMb')}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-navy">Modules inclus</p>
            <div className="grid max-h-60 gap-2 overflow-y-auto rounded-lg border border-line p-3 sm:grid-cols-2">
              {modules.map((m) => (
                <CheckboxField
                  key={m.code}
                  label={m.name}
                  checked={selectedSet.has(m.code)}
                  onChange={(on) =>
                    setSelected((s) => (on ? [...s, m.code] : s.filter((c) => c !== m.code)))
                  }
                />
              ))}
            </div>
            {missing.length > 0 && (
              <p className="text-sm text-warning">
                À ajouter aussi (dépendances) :{' '}
                {[...new Set(missing)].map((c) => names.get(c) ?? c).join(', ')}
              </p>
            )}
          </div>
          <CheckboxField
            label="Offre proposée aux nouveaux abonnements"
            checked={isActive}
            onChange={setIsActive}
          />
        </fieldset>
        {error && (
          <Alert tone="error">
            {error.details ? 'Corrigez les champs signalés.' : error.message}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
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
