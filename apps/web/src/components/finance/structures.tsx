'use client';

import {
  ENROLLMENT_TYPES,
  ENROLLMENT_TYPE_LABELS,
  type AcademicTreeDegree,
  type AcademicYearOption,
  type EnrollmentType,
  type FeeStructureDto,
  type FeeTypeDto,
  type FinanceSettingsDto,
  type PaginatedResult,
} from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { Copy, Pencil, Plus, Table2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { LabeledSwitch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDay, parseFcfa } from './shared';

const pct = (share: number) =>
  `${(share / 100).toLocaleString('fr-SN', { maximumFractionDigits: 2 })} %`;

/** Grilles tarifaires de l'année de travail. */
export function StructuresList() {
  const toast = useToast();
  const canManage = useCan('finance.fee_structure.manage');
  const years = useApi<{ selected: AcademicYearOption | null; years: AcademicYearOption[] }>(
    '/academic-years/options',
  ).data;
  const [yearId, setYearId] = useState('');
  const year = yearId || years?.selected?.id || '';
  const { data, error, loading, reload } = useApi<PaginatedResult<FeeStructureDto>>(
    year ? `/finance/fee-structures?pageSize=100&academicYearId=${year}` : null,
  );
  const [editing, setEditing] = useState<
    FeeStructureDto | 'new' | { copy: FeeStructureDto } | null
  >(null);
  const [deleting, setDeleting] = useState<FeeStructureDto | null>(null);
  const [busy, setBusy] = useState(false);
  if (!years || (loading && !data)) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  const rows = data?.data ?? [];

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    const result = await apiFetch(`/finance/fee-structures/${deleting.id}`, { method: 'DELETE' });
    setBusy(false);
    setDeleting(null);
    if (!result.ok) toast.error(result.error.message);
    else {
      toast.success('Grille supprimée. Les factures déjà établies sont conservées.');
      reload();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-56">
          <SelectField
            label="Année académique"
            value={year}
            onChange={(e) => setYearId(e.target.value)}
          >
            {years.years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </SelectField>
        </div>
        {canManage && year && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Nouvelle grille
          </Button>
        )}
      </div>
      <Alert tone="info">
        À l’inscription, l’étudiant est facturé selon la grille active la plus précise (niveau, puis
        formation, catégorie d’étudiant et type d’inscription), avec son plan d’échéances par
        défaut.
      </Alert>
      {rows.length === 0 ? (
        <EmptyState icon={<Table2 className="size-5" />} title="Aucune grille pour cette année">
          Une grille fixe les frais (dossier, inscription, scolarité…) d’une formation ou d’un
          niveau, et leurs échéances.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((s) => (
            <Card
              key={s.id}
              title={s.name}
              description={[
                s.programName ?? 'Toutes les formations',
                s.levelName,
                s.studentCategory ? `catégorie ${s.studentCategory}` : null,
                s.enrollmentTypes.length
                  ? s.enrollmentTypes.map((t) => ENROLLMENT_TYPE_LABELS[t].toLowerCase()).join(', ')
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              actions={
                canManage && (
                  <>
                    <Button
                      size="sm"
                      variant="subtle"
                      aria-label="Dupliquer"
                      onClick={() => setEditing({ copy: s })}
                    >
                      <Copy className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="subtle"
                      aria-label="Modifier"
                      onClick={() => setEditing(s)}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="subtle"
                      aria-label="Supprimer"
                      onClick={() => setDeleting(s)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </>
                )
              }
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {s.active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}
                <span className="text-sm text-muted">{s.invoiceCount} facture(s) établie(s)</span>
              </div>
              <ul className="divide-y divide-line text-sm">
                {s.items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-3 py-1.5">
                    <span className="text-navy">
                      {i.label}
                      {!i.inInstallments && (
                        <span className="ml-1.5 text-xs text-muted">à la 1re échéance</span>
                      )}
                    </span>
                    <span className="tabular-nums text-navy">{formatFcfa(i.amount)}</span>
                  </li>
                ))}
                <li className="flex justify-between gap-3 py-1.5 font-semibold text-navy">
                  <span>Total</span>
                  <span className="tabular-nums">{formatFcfa(s.total)}</span>
                </li>
              </ul>
              <div className="mt-3 space-y-1 text-xs text-muted">
                {s.plans.map((p) => (
                  <p key={p.id}>
                    <span className="font-medium text-navy">
                      {p.name}
                      {p.isDefault ? ' (par défaut)' : ''}
                    </span>{' '}
                    : {p.steps.map((st) => `${pct(st.share)} le ${frDay(st.dueDate)}`).join(' · ')}
                  </p>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
      {editing && (
        <StructureEditor
          academicYearId={year}
          initial={editing === 'new' ? null : 'copy' in editing ? editing.copy : editing}
          copy={editing !== 'new' && 'copy' in editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast.success('Grille enregistrée.');
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Supprimer la grille"
        message={`La grille « ${deleting?.name ?? ''} » ne servira plus aux nouvelles inscriptions. Les factures déjà établies ne changent pas.`}
        confirmLabel="Supprimer"
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

interface ItemForm {
  feeTypeId: string;
  label: string;
  amount: string;
  inInstallments: boolean;
}
interface StepForm {
  label: string;
  dueDate: string;
  percent: string;
}
interface PlanForm {
  name: string;
  isDefault: boolean;
  steps: StepForm[];
}

function StructureEditor({
  academicYearId,
  initial,
  copy,
  onClose,
  onSaved,
}: {
  academicYearId: string;
  initial: FeeStructureDto | null;
  copy: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const feeTypes = (useApi<FeeTypeDto[]>('/finance/fee-types').data ?? []).filter(
    (t) => !t.archived,
  );
  const tree = useApi<AcademicTreeDegree[]>('/academics/tree').data ?? [];
  const categories = useApi<FinanceSettingsDto>('/finance/settings').data?.studentCategories ?? [];
  const programs = tree.flatMap((d) => d.programs);
  const [name, setName] = useState(
    initial ? (copy ? `${initial.name} (copie)` : initial.name) : '',
  );
  const [programId, setProgramId] = useState(initial?.programId ?? '');
  const [levelId, setLevelId] = useState(initial?.levelId ?? '');
  const [category, setCategory] = useState(initial?.studentCategory ?? '');
  const [types, setTypes] = useState<EnrollmentType[]>(initial?.enrollmentTypes ?? []);
  const [active, setActive] = useState(initial?.active ?? true);
  const [items, setItems] = useState<ItemForm[]>(
    initial?.items.map((i) => ({
      feeTypeId: i.feeTypeId,
      label: i.label,
      amount: String(i.amount),
      inInstallments: i.inInstallments,
    })) ?? [{ feeTypeId: '', label: '', amount: '', inInstallments: true }],
  );
  const [plans, setPlans] = useState<PlanForm[]>(
    initial?.plans.map((p) => ({
      name: p.name,
      isDefault: p.isDefault,
      steps: p.steps.map((s) => ({
        label: s.label,
        dueDate: s.dueDate,
        percent: String(s.share / 100),
      })),
    })) ?? [
      {
        name: 'Paiement intégral',
        isDefault: true,
        steps: [{ label: 'Paiement intégral', dueDate: '', percent: '100' }],
      },
    ],
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const levels = programs.find((p) => p.id === programId)?.levels ?? [];
  const total = items.reduce((s, i) => s + (parseFcfa(i.amount) || 0), 0);
  const setItem = (k: number, patch: Partial<ItemForm>) =>
    setItems((xs) => xs.map((x, i) => (i === k ? { ...x, ...patch } : x)));
  const setPlan = (k: number, patch: Partial<PlanForm>) =>
    setPlans((xs) => xs.map((x, i) => (i === k ? { ...x, ...patch } : x)));
  const setStep = (p: number, k: number, patch: Partial<StepForm>) =>
    setPlan(p, { steps: plans[p]!.steps.map((s, i) => (i === k ? { ...s, ...patch } : s)) });

  /** Plan en N tranches égales (le reste des centièmes de pourcentage va à la dernière). */
  function splitPlan(p: number, n: number) {
    const base = Math.floor(10_000 / n);
    const steps = Array.from({ length: n }, (_, i) => ({
      label: n === 1 ? 'Paiement intégral' : `${i + 1}${i === 0 ? 're' : 'e'} tranche`,
      dueDate: plans[p]!.steps[i]?.dueDate ?? '',
      percent: String((i === n - 1 ? 10_000 - base * (n - 1) : base) / 100),
    }));
    setPlan(p, { steps, name: plans[p]!.name || (n === 1 ? 'Intégral' : `${n} tranches`) });
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const body = {
      academicYearId,
      name,
      programId: programId || null,
      levelId: levelId || null,
      studentCategory: category || null,
      enrollmentTypes: types,
      active,
      items: items.map((i) => ({
        feeTypeId: i.feeTypeId,
        label: i.label,
        amount: parseFcfa(i.amount),
        inInstallments: i.inInstallments,
      })),
      plans: plans.map((p) => ({
        name: p.name,
        isDefault: p.isDefault,
        steps: p.steps.map((s) => ({
          label: s.label,
          dueDate: s.dueDate,
          share: Math.round(Number(s.percent.replace(',', '.')) * 100),
        })),
      })),
    };
    const result = await apiFetch(
      initial && !copy ? `/finance/fee-structures/${initial.id}` : '/finance/fee-structures',
      { method: initial && !copy ? 'PUT' : 'POST', body },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={initial && !copy ? 'Modifier la grille' : 'Nouvelle grille tarifaire'}
      wide
    >
      <form
        className="space-y-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Nom *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldError(error, 'name')}
          />
          <div className="flex items-end pb-2">
            <LabeledSwitch checked={active} onChange={setActive} label="Grille active" />
          </div>
          <SelectField
            label="Formation"
            value={programId}
            onChange={(e) => {
              setProgramId(e.target.value);
              setLevelId('');
            }}
          >
            <option value="">Toutes les formations</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Niveau"
            value={levelId}
            onChange={(e) => setLevelId(e.target.value)}
            disabled={!programId}
            error={fieldError(error, 'levelId')}
          >
            <option value="">Tous les niveaux</option>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Catégorie d’étudiant"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            error={fieldError(error, 'studentCategory')}
            hint={
              categories.length === 0
                ? 'Les catégories se définissent dans les réglages financiers.'
                : undefined
            }
          >
            <option value="">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectField>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-navy">
            Types d’inscription concernés{' '}
            <span className="font-normal text-muted">(aucun coché : tous)</span>
          </legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {ENROLLMENT_TYPES.filter((t) => t !== 'suspension' && t !== 'reinstatement').map(
              (t) => (
                <CheckboxField
                  key={t}
                  label={ENROLLMENT_TYPE_LABELS[t]}
                  checked={types.includes(t)}
                  onChange={(on) => setTypes((xs) => (on ? [...xs, t] : xs.filter((x) => x !== t)))}
                />
              ),
            )}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-navy">Frais</legend>
          {items.map((i, k) => (
            <div key={k} className="grid items-end gap-2 sm:grid-cols-[1.2fr_1.6fr_1fr_auto_auto]">
              <SelectField
                label="Type *"
                value={i.feeTypeId}
                onChange={(e) => {
                  const t = feeTypes.find((x) => x.id === e.target.value);
                  setItem(k, {
                    feeTypeId: e.target.value,
                    label: i.label || t?.name || '',
                    inInstallments: t ? t.category === 'tuition' : i.inInstallments,
                  });
                }}
                error={fieldError(error, `items.${k}.feeTypeId`)}
              >
                <option value="">Choisir…</option>
                {feeTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </SelectField>
              <Field
                label="Libellé *"
                value={i.label}
                onChange={(e) => setItem(k, { label: e.target.value })}
                error={fieldError(error, `items.${k}.label`)}
              />
              <Field
                label="Montant (FCFA) *"
                inputMode="numeric"
                value={i.amount}
                onChange={(e) => setItem(k, { amount: e.target.value })}
                error={fieldError(error, `items.${k}.amount`)}
              />
              <div className="pb-2">
                <CheckboxField
                  label="Échelonné"
                  checked={i.inInstallments}
                  onChange={(on) => setItem(k, { inInstallments: on })}
                />
              </div>
              <Button
                type="button"
                variant="subtle"
                aria-label="Retirer"
                disabled={items.length === 1}
                onClick={() => setItems((xs) => xs.filter((_, x) => x !== k))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setItems((xs) => [
                  ...xs,
                  { feeTypeId: '', label: '', amount: '', inInstallments: true },
                ])
              }
            >
              <Plus className="size-4" />
              Ajouter un frais
            </Button>
            <p className="text-sm text-navy">
              Total : <b className="tabular-nums">{formatFcfa(total)}</b>
            </p>
          </div>
          <p className="text-xs text-muted">
            Un frais non échelonné (dossier, inscription) est exigé en entier à la première
            échéance.
          </p>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-navy">Plans d’échéances</legend>
          {plans.map((p, pi) => {
            const sum = p.steps.reduce(
              (s, st) => s + (Number(st.percent.replace(',', '.')) || 0),
              0,
            );
            return (
              <div key={pi} className="space-y-2 rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-48 flex-1">
                    <Field
                      label="Nom du plan *"
                      value={p.name}
                      onChange={(e) => setPlan(pi, { name: e.target.value })}
                      error={fieldError(error, `plans.${pi}.name`)}
                    />
                  </div>
                  {[1, 2, 3].map((n) => (
                    <Button
                      key={n}
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => splitPlan(pi, n)}
                    >
                      {n === 1 ? 'Intégral' : `${n} tranches`}
                    </Button>
                  ))}
                  <div className="pb-1.5">
                    <CheckboxField
                      label="Par défaut"
                      checked={p.isDefault}
                      onChange={(on) =>
                        setPlans((xs) =>
                          xs.map((x, i) => ({ ...x, isDefault: i === pi ? on : false })),
                        )
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    variant="subtle"
                    aria-label="Retirer le plan"
                    disabled={plans.length === 1}
                    onClick={() => setPlans((xs) => xs.filter((_, i) => i !== pi))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                {p.steps.map((st, si) => (
                  <div
                    key={si}
                    className="grid items-end gap-2 sm:grid-cols-[1.4fr_1fr_0.8fr_auto]"
                  >
                    <Field
                      label="Échéance"
                      value={st.label}
                      onChange={(e) => setStep(pi, si, { label: e.target.value })}
                    />
                    <Field
                      label="Date limite *"
                      type="date"
                      value={st.dueDate}
                      onChange={(e) => setStep(pi, si, { dueDate: e.target.value })}
                      error={fieldError(error, `plans.${pi}.steps.${si}.dueDate`)}
                    />
                    <Field
                      label="Part (%) *"
                      inputMode="decimal"
                      value={st.percent}
                      onChange={(e) => setStep(pi, si, { percent: e.target.value })}
                    />
                    <Button
                      type="button"
                      variant="subtle"
                      aria-label="Retirer l’échéance"
                      disabled={p.steps.length === 1}
                      onClick={() => setPlan(pi, { steps: p.steps.filter((_, i) => i !== si) })}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setPlan(pi, {
                        steps: [
                          ...p.steps,
                          { label: `Échéance ${p.steps.length + 1}`, dueDate: '', percent: '' },
                        ],
                      })
                    }
                  >
                    <Plus className="size-4" />
                    Ajouter une échéance
                  </Button>
                  <span
                    className={
                      Math.abs(sum - 100) < 0.001 ? 'text-xs text-success' : 'text-xs text-danger'
                    }
                  >
                    Total des parts : {sum.toLocaleString('fr-SN', { maximumFractionDigits: 2 })} %
                  </span>
                </div>
                {fieldError(error, `plans.${pi}.steps`) && (
                  <p className="text-xs text-danger">{fieldError(error, `plans.${pi}.steps`)}</p>
                )}
              </div>
            );
          })}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              setPlans((xs) => [
                ...xs,
                {
                  name: '',
                  isDefault: false,
                  steps: [{ label: 'Paiement intégral', dueDate: '', percent: '100' }],
                },
              ])
            }
          >
            <Plus className="size-4" />
            Ajouter un plan
          </Button>
        </fieldset>

        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
