'use client';

import { formatFcfa } from '@educore/shared';
import {
  PAYROLL_ITEM_KINDS,
  PAYROLL_ITEM_KIND_LABELS,
  type EmployeeRowDto,
  type PaginatedResult,
  type PayrollPeriodDto,
} from '@educore/validation';
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { KpiCard } from '@/components/ui/kpi-card';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDate } from './common';

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

function shift(period: string, delta: number): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function monthLabel(period: string): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return `${MONTHS[m - 1]} ${y}`;
}

/**
 * Rémunérations du mois : reprise des salaires des contrats, primes et retenues, clôture, export Excel.
 * EDUCORE ne calcule ni cotisations ni impôt : l'export alimente le logiciel de paie ou le cabinet comptable.
 */
export function Payroll() {
  const toast = useToast();
  const canExport = useCan('hr.payroll.export');
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const { data, error, loading, reload, mutate } = useApi<PayrollPeriodDto>(
    `/hr/payroll/${period}`,
  );
  const [busy, setBusy] = useState<'prepare' | 'close' | null>(null);
  const [adding, setAdding] = useState(false);
  const [closing, setClosing] = useState(false);

  async function prepare() {
    setBusy('prepare');
    const result = await apiFetch<PayrollPeriodDto & { added: number }>(
      `/hr/payroll/${period}/prepare`,
      {
        method: 'POST',
      },
    );
    setBusy(null);
    if (result.ok) {
      mutate(result.data);
      toast.success(
        result.data.added > 0
          ? `${result.data.added} salaire(s) repris des contrats.`
          : 'Aucun nouveau salaire à reprendre.',
      );
    } else toast.error(result.error.message);
  }

  async function close() {
    setBusy('close');
    const result = await apiFetch<PayrollPeriodDto>(`/hr/payroll/${period}/close`, {
      method: 'POST',
    });
    setBusy(null);
    setClosing(false);
    if (result.ok) {
      mutate(result.data);
      toast.success('Mois clôturé.');
    } else toast.error(result.error.message);
  }

  async function removeItem(id: string) {
    const result = await apiFetch<PayrollPeriodDto>(`/hr/payroll/items/${id}`, {
      method: 'DELETE',
    });
    if (result.ok) mutate(result.data);
    else toast.error(result.error.message);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1 shadow-card">
          <Button
            variant="subtle"
            size="sm"
            onClick={() => setPeriod((p) => shift(p, -1))}
            aria-label="Mois précédent"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-36 text-center text-sm font-semibold capitalize text-navy">
            {monthLabel(period)}
          </span>
          <Button
            variant="subtle"
            size="sm"
            onClick={() => setPeriod((p) => shift(p, 1))}
            aria-label="Mois suivant"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
        {data && (
          <div className="flex flex-wrap gap-2">
            {data.closed ? (
              <Badge tone="neutral">
                <Lock className="mr-1 inline size-3" aria-hidden />
                Clôturé le {frDate(data.closedAt)}
                {data.closedBy ? ` par ${data.closedBy}` : ''}
              </Badge>
            ) : (
              <>
                <Button
                  variant="secondary"
                  icon={<RefreshCw className="size-4" />}
                  loading={busy === 'prepare'}
                  onClick={() => void prepare()}
                >
                  Reprendre les salaires des contrats
                </Button>
                <Button
                  variant="secondary"
                  icon={<Plus className="size-4" />}
                  onClick={() => setAdding(true)}
                >
                  Prime ou retenue
                </Button>
                <Button
                  icon={<Lock className="size-4" />}
                  disabled={data.employees.length === 0}
                  onClick={() => setClosing(true)}
                >
                  Clôturer le mois
                </Button>
              </>
            )}
            {canExport && data.employees.length > 0 && (
              <a
                href={`/api/v1/hr/payroll/${period}/export`}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-navy shadow-sm ring-1 ring-line hover:bg-surface"
              >
                <Download className="size-4" aria-hidden />
                Exporter (Excel)
              </a>
            )}
          </div>
        )}
      </div>

      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiCard
              label="Gains"
              value={formatFcfa(data.totals.earnings)}
              icon={<Banknote className="size-5" />}
              tone="success"
            />
            <KpiCard
              label="Retenues"
              value={formatFcfa(data.totals.deductions)}
              icon={<Banknote className="size-5" />}
              tone="warning"
            />
            <KpiCard
              label="Gains − retenues"
              value={formatFcfa(data.totals.balance)}
              hint={`${data.employees.length} employé(s) · indicatif, avant cotisations`}
              icon={<Banknote className="size-5" />}
              tone="primary"
            />
          </div>
          <Card title="Éléments du mois">
            {data.employees.length === 0 ? (
              <EmptyState title="Aucun élément ce mois-ci" icon={<Banknote className="size-5" />}>
                Reprenez les salaires des contrats en cours, puis ajoutez les primes et retenues.
              </EmptyState>
            ) : (
              <Table>
                <THead>
                  <tr>
                    <Th>Employé</Th>
                    <Th>Éléments</Th>
                    <Th align="right">Gains</Th>
                    <Th align="right">Retenues</Th>
                    <Th align="right">Solde</Th>
                  </tr>
                </THead>
                <tbody>
                  {data.employees.map((e) => (
                    <Tr key={e.employeeId}>
                      <Td className="align-top">
                        <p className="font-medium text-navy">{e.name}</p>
                        <p className="text-xs text-muted">
                          {e.employeeNumber}
                          {e.positionTitle ? ` · ${e.positionTitle}` : ''}
                        </p>
                      </Td>
                      <Td>
                        <ul className="space-y-1">
                          {e.items.map((i) => (
                            <li key={i.id} className="flex items-center gap-2 text-sm">
                              <span
                                className={i.kind === 'earning' ? 'text-success' : 'text-danger'}
                              >
                                {i.kind === 'earning' ? '+' : '−'}
                              </span>
                              <span className="text-navy">{i.label}</span>
                              <span className="tabular-nums text-muted">
                                {formatFcfa(i.amount)}
                              </span>
                              {!data.closed && (
                                <button
                                  type="button"
                                  onClick={() => void removeItem(i.id)}
                                  className="rounded p-0.5 text-muted hover:bg-surface hover:text-danger"
                                  aria-label={`Retirer « ${i.label} »`}
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </Td>
                      <Td align="right" className="align-top tabular-nums">
                        {formatFcfa(e.earnings)}
                      </Td>
                      <Td align="right" className="align-top tabular-nums">
                        {formatFcfa(e.deductions)}
                      </Td>
                      <Td align="right" className="align-top font-semibold tabular-nums text-navy">
                        {formatFcfa(e.balance)}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      ) : null}

      {adding && (
        <ItemDialog
          period={period}
          onClose={() => setAdding(false)}
          onSaved={(next) => {
            setAdding(false);
            mutate(next);
          }}
        />
      )}
      <ConfirmDialog
        open={closing}
        title={`Clôturer ${monthLabel(period)} ?`}
        message="Une fois clôturé, le mois ne peut plus être modifié. L’export reste disponible."
        confirmLabel="Clôturer"
        loading={busy === 'close'}
        onConfirm={() => void close()}
        onClose={() => setClosing(false)}
      />
    </div>
  );
}

function ItemDialog({
  period,
  onClose,
  onSaved,
}: {
  period: string;
  onClose: () => void;
  onSaved: (next: PayrollPeriodDto) => void;
}) {
  const employees = useApi<PaginatedResult<EmployeeRowDto>>(
    '/hr/employees?status=active&pageSize=100&sort=lastName',
  );
  const [form, setForm] = useState({ employeeId: '', kind: 'earning', label: '', amount: '' });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await apiFetch<PayrollPeriodDto>(`/hr/payroll/${period}/items`, {
      body: { ...form, amount: Number(form.amount.replace(/\s/g, '')) },
    });
    setSaving(false);
    if (result.ok) onSaved(result.data);
    else setError(result.error);
  }

  return (
    <Dialog open onClose={onClose} title="Prime ou retenue">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <SelectField
          label="Employé"
          value={form.employeeId}
          onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
          error={fieldError(error, 'employeeId')}
        >
          <option value="">Choisir…</option>
          {employees.data?.data.map((e) => (
            <option key={e.id} value={e.id}>
              {e.lastName} {e.firstName} ({e.employeeNumber})
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Nature"
            value={form.kind}
            onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
          >
            {PAYROLL_ITEM_KINDS.map((k) => (
              <option key={k} value={k}>
                {PAYROLL_ITEM_KIND_LABELS[k]}
              </option>
            ))}
          </SelectField>
          <Field
            label="Montant (FCFA)"
            inputMode="numeric"
            value={form.amount}
            onChange={(e) =>
              setForm((f) => ({ ...f, amount: e.target.value.replace(/[^\d\s]/g, '') }))
            }
            error={fieldError(error, 'amount')}
          />
        </div>
        <Field
          label="Libellé"
          value={form.label}
          onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
          placeholder="Ex. Heures complémentaires, avance sur salaire"
          error={fieldError(error, 'label')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Ajouter
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
