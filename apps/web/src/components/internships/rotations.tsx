'use client';

import type { CareUnitDto, RotationPlanDto } from '@educore/validation';
import { AlertTriangle, CalendarRange, Plus, Send, Shuffle, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDate } from './common';

type PlanSummary = {
  id: string;
  title: string;
  classId: string;
  className: string;
  status: 'draft' | 'published';
  periods: number;
};
type ClassOption = { id: string; name: string; code: string };

/** Plans de rotations : une promotion passe par plusieurs services, période après période. */
export function RotationPlans() {
  const plans = useApi<PlanSummary[]>('/clinical/rotations');
  const [creating, setCreating] = useState(false);
  if (plans.loading && !plans.data) return <Loading />;
  if (plans.error) return <LoadError message={plans.error.message} onRetry={plans.reload} />;
  return (
    <Card
      title="Plans de rotations"
      actions={
        <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
          Nouveau plan
        </Button>
      }
    >
      {plans.data?.length ? (
        <ul className="divide-y divide-line">
          {plans.data.map((p) => (
            <li key={p.id}>
              <Link
                href={`/sante/rotations/${p.id}`}
                className="flex items-center justify-between gap-3 py-3 hover:bg-surface/60"
              >
                <span>
                  <span className="block font-medium text-navy">{p.title}</span>
                  <span className="text-sm text-muted">
                    {p.className} · {p.periods} période(s)
                  </span>
                </span>
                <Badge tone={p.status === 'published' ? 'success' : 'neutral'}>
                  {p.status === 'published' ? 'Publié' : 'Brouillon'}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Aucun plan" icon={<CalendarRange className="size-6" />}>
          Créez un plan : la classe, les périodes et les services ; EDUCORE propose la répartition.
        </EmptyState>
      )}
      {creating && <PlanDialog onClose={() => setCreating(false)} />}
    </Card>
  );
}

function PlanDialog({ onClose }: { onClose: () => void }) {
  const classes = useApi<{ data: ClassOption[] }>('/classes?pageSize=100');
  const units = useApi<CareUnitDto[]>('/clinical/units');
  const [form, setForm] = useState({ classId: '', title: '' });
  const [periods, setPeriods] = useState([{ startDate: '', endDate: '' }]);
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const r = await apiFetch<RotationPlanDto>('/clinical/rotations', {
      body: { ...form, periods, careUnitIds: unitIds },
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    window.location.assign(`/sante/rotations/${r.data.id}`);
  }

  return (
    <Dialog open onClose={onClose} title="Nouveau plan de rotations" wide>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Classe"
            value={form.classId}
            onChange={(e) => setForm({ ...form, classId: e.target.value })}
            error={fieldError(error, 'classId')}
          >
            <option value="">— Choisir —</option>
            {classes.data?.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <Field
            label="Titre"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Ex. Rotations du semestre 2"
            error={fieldError(error, 'title')}
          />
        </div>
        <div>
          <p className="text-sm font-medium text-navy">Périodes</p>
          <ul className="mt-2 space-y-2">
            {periods.map((p, i) => (
              <li key={i} className="flex flex-wrap items-end gap-3">
                <span className="pb-2.5 text-sm text-muted">Période {i + 1}</span>
                <Field
                  label="Début"
                  type="date"
                  value={p.startDate}
                  onChange={(e) =>
                    setPeriods(
                      periods.map((x, j) => (j === i ? { ...x, startDate: e.target.value } : x)),
                    )
                  }
                />
                <Field
                  label="Fin"
                  type="date"
                  value={p.endDate}
                  onChange={(e) =>
                    setPeriods(
                      periods.map((x, j) => (j === i ? { ...x, endDate: e.target.value } : x)),
                    )
                  }
                />
                {periods.length > 1 && (
                  <button
                    type="button"
                    aria-label="Retirer la période"
                    className="mb-2 rounded p-1 text-muted hover:text-danger"
                    onClick={() => setPeriods(periods.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            icon={<Plus className="size-4" />}
            onClick={() => setPeriods([...periods, { startDate: '', endDate: '' }])}
          >
            Ajouter une période
          </Button>
          {fieldError(error, 'periods') && (
            <p className="mt-1 text-sm text-danger">{fieldError(error, 'periods')}</p>
          )}
        </div>
        <div>
          <p className="text-sm font-medium text-navy">Services de la rotation</p>
          {units.data?.length ? (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {units.data.map((u) => (
                <label
                  key={u.id}
                  className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={unitIds.includes(u.id)}
                    onChange={(e) =>
                      setUnitIds(
                        e.target.checked ? [...unitIds, u.id] : unitIds.filter((x) => x !== u.id),
                      )
                    }
                  />
                  <span>
                    {u.name}{' '}
                    <span className="text-muted">
                      · {u.organizationName} · {u.capacity} place(s)
                    </span>
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted">
              Ajoutez d’abord des services aux terrains de stage (Stages → Partenaires).
            </p>
          )}
          {fieldError(error, 'careUnitIds') && (
            <p className="mt-1 text-sm text-danger">{fieldError(error, 'careUnitIds')}</p>
          )}
        </div>
        {error && error.code !== 'VALIDATION_ERROR' && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Créer le plan
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Grille du plan : étudiants × périodes ; une case = le service du stagiaire, modifiable. */
export function RotationGrid({ id }: { id: string }) {
  const toast = useToast();
  const plan = useApi<RotationPlanDto>(`/clinical/rotations/${id}`);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmAuto, setConfirmAuto] = useState(false);

  if (plan.loading && !plan.data) return <Loading />;
  if (plan.error || !plan.data)
    return <LoadError message={plan.error?.message ?? 'Plan introuvable.'} onRetry={plan.reload} />;
  const p = plan.data;
  const units = new Map(p.careUnits.map((u) => [u.id, u]));
  const overloaded = new Set(p.overloads.map((o) => `${o.careUnitId}:${o.period}`));
  const count = (unitId: string, period: number) =>
    p.students.filter((s) => p.assignments[`${s.id}:${period}`] === unitId).length;

  async function run(path: string, body?: unknown, key = path) {
    setBusy(key);
    const r = await apiFetch<RotationPlanDto>(`/clinical/rotations/${id}/${path}`, {
      method: path === 'assign' ? 'PUT' : 'POST',
      body: body ?? {},
    });
    setBusy(null);
    if (!r.ok) return toast.error(r.error.message);
    plan.reload();
  }

  const assigned = Object.keys(p.assignments).length;
  const total = p.students.length * p.periods.length;

  return (
    <div className="space-y-6">
      <Card
        title={p.title}
        description={`${p.className} · ${p.students.length} étudiant(s) · ${p.periods.length} période(s) · ${assigned} / ${total} case(s) affectée(s)`}
        actions={
          <div className="flex flex-wrap gap-2">
            {p.status === 'draft' && (
              <Button
                variant="secondary"
                icon={<Shuffle className="size-4" />}
                loading={busy === 'auto'}
                onClick={() => setConfirmAuto(true)}
              >
                Proposer une répartition
              </Button>
            )}
            {p.status === 'draft' ? (
              <Button
                icon={<Send className="size-4" />}
                loading={busy === 'publish'}
                onClick={() => void run('publish')}
              >
                Publier
              </Button>
            ) : (
              <Badge tone="success">Publié</Badge>
            )}
          </div>
        }
      >
        {p.overloads.length > 0 && (
          <Alert tone="warning" className="mb-4">
            <span className="flex items-center gap-2">
              <AlertTriangle className="size-4" />
              {p.overloads.length} dépassement(s) de capacité (stages d’autres plans compris) : voir
              les cases en orange.
            </span>
          </Alert>
        )}
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white px-3 py-2 text-left font-medium text-muted">
                  Étudiant
                </th>
                {p.periods.map((per) => (
                  <th key={per.index} className="px-3 py-2 text-left font-medium text-muted">
                    Période {per.index}
                    <span className="block text-xs font-normal">
                      {frDate(per.startDate)} → {frDate(per.endDate)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.students.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="sticky left-0 border-t border-line bg-white px-3 py-2 whitespace-nowrap text-navy">
                    {s.lastName} {s.firstName}
                    <span className="block text-xs text-muted">{s.matricule}</span>
                  </td>
                  {p.periods.map((per) => {
                    const key = `${s.id}:${per.index}`;
                    const unitId = p.assignments[key] ?? '';
                    const hot = unitId && overloaded.has(`${unitId}:${per.index}`);
                    return (
                      <td key={per.index} className="border-t border-line px-2 py-1.5">
                        <select
                          aria-label={`${s.lastName} ${s.firstName}, période ${per.index}`}
                          value={unitId}
                          disabled={busy !== null}
                          onChange={(e) =>
                            void run(
                              'assign',
                              {
                                studentId: s.id,
                                period: per.index,
                                careUnitId: e.target.value || null,
                              },
                              key,
                            )
                          }
                          className={`h-9 w-full min-w-[160px] rounded-lg border px-2 ${
                            hot
                              ? 'border-warning bg-warning/15'
                              : unitId
                                ? 'border-primary/30 bg-primary-light'
                                : 'border-line bg-white text-muted'
                          }`}
                        >
                          <option value="">— Non affecté —</option>
                          {p.careUnits.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Occupation des services">
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-2 font-medium">Service</th>
                {p.periods.map((per) => (
                  <th key={per.index} className="py-2 font-medium">
                    P{per.index}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.careUnits.map((u) => (
                <tr key={u.id} className="border-t border-line">
                  <td className="py-2 text-navy">
                    {u.name} <span className="text-muted">· {u.organizationName}</span>
                  </td>
                  {p.periods.map((per) => {
                    const n = count(u.id, per.index);
                    const hot = overloaded.has(`${u.id}:${per.index}`);
                    return (
                      <td
                        key={per.index}
                        className={`py-2 ${hot ? 'font-semibold text-danger' : 'text-navy'}`}
                      >
                        {n} / {units.get(u.id)?.capacity}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmAuto}
        title="Proposer une répartition"
        message="Les affectations actuelles de ce plan (stages pas encore commencés) sont remplacées par une répartition qui fait tourner chaque étudiant sur les services, sans dépasser leur capacité."
        confirmLabel="Proposer"
        onConfirm={() => {
          setConfirmAuto(false);
          void run('auto');
        }}
        onClose={() => setConfirmAuto(false)}
      />
    </div>
  );
}
