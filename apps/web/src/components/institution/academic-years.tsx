'use client';

import {
  ACADEMIC_PERIOD_TYPES,
  ACADEMIC_PERIOD_TYPE_LABELS,
  ACADEMIC_YEAR_STATUS_LABELS,
  type AcademicPeriodDto,
  type AcademicYearDto,
  type PaginatedResult,
} from '@educore/validation';
import { useRouter } from 'next/navigation';
import { CalendarDays, Plus } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { apiFetch, fieldError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { EntityForm } from './campuses';

function frDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const STATUS_TONE = { preparation: 'warning', open: 'success', closed: 'neutral' } as const;

type YearAction = 'open' | 'set-current' | 'close' | 'delete';

const ACTION_TEXT: Record<
  YearAction,
  { title: string; message: string; confirm: string; danger?: boolean }
> = {
  open: {
    title: 'Ouvrir l’année',
    message:
      'L’année passe au statut « ouverte » : elle pourra recevoir les inscriptions, cours et évaluations.',
    confirm: 'Ouvrir',
  },
  'set-current': {
    title: 'Désigner comme année courante',
    message:
      'Cette année deviendra l’année proposée par défaut à tous les utilisateurs. L’année courante actuelle ne le sera plus.',
    confirm: 'Désigner',
  },
  close: {
    title: 'Clôturer l’année',
    message:
      'L’année passera en lecture seule, définitivement. Aucune donnée n’est supprimée. Cette action ne peut pas être annulée.',
    confirm: 'Clôturer',
    danger: true,
  },
  delete: {
    title: 'Supprimer l’année',
    message: 'Seule une année vide (sans période), ni courante ni clôturée, peut être supprimée.',
    confirm: 'Supprimer',
    danger: true,
  },
};

export function AcademicYears() {
  const router = useRouter();
  const canManage = useCan('institution.academic_year.manage');
  const canClose = useCan('institution.academic_year.close');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<PaginatedResult<AcademicYearDto>>(
    `/academic-years?page=${page}&pageSize=10`,
  );
  const [yearForm, setYearForm] = useState<AcademicYearDto | 'new' | null>(null);
  const [periodForm, setPeriodForm] = useState<{
    year: AcademicYearDto;
    period: AcademicPeriodDto | null;
  } | null>(null);
  const [pending, setPending] = useState<{ year: AcademicYearDto; action: YearAction } | null>(
    null,
  );
  const [deletingPeriod, setDeletingPeriod] = useState<AcademicPeriodDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const toast = useToast();
  const refresh = () => {
    reload();
    router.refresh(); // le sélecteur d'année du header relit ses choix
  };

  async function runAction() {
    if (!pending) return;
    setBusy(true);
    setActionError(null);
    const { year, action } = pending;
    const result =
      action === 'delete'
        ? await apiFetch(`/academic-years/${year.id}`, { method: 'DELETE' })
        : await apiFetch(`/academic-years/${year.id}/${action}`, { method: 'POST' });
    setBusy(false);
    if (!result.ok) {
      setActionError(result.error.message);
      return;
    }
    toast.success(
      {
        open: 'Année ouverte.',
        'set-current': `${year.name} est l’année courante.`,
        close: 'Année clôturée.',
        delete: 'Année supprimée.',
      }[action],
    );
    setPending(null);
    refresh();
  }

  async function deletePeriod() {
    if (!deletingPeriod) return;
    setBusy(true);
    setActionError(null);
    const result = await apiFetch(`/academic-periods/${deletingPeriod.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) {
      setActionError(result.error.message);
      return;
    }
    toast.success('Période supprimée.');
    setDeletingPeriod(null);
    reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Une seule année courante par établissement. Les périodes (semestres, inscriptions,
          examens, vacances) sont comprises dans leur année.
        </p>
        {canManage && (
          <Button icon={<Plus className="size-4" />} onClick={() => setYearForm('new')}>
            Nouvelle année
          </Button>
        )}
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState title="Aucune année académique" icon={<CalendarDays className="size-5" />}>
          {canManage
            ? 'Créez la première année, par exemple « 2026-2027 ».'
            : 'Aucune année n’a encore été créée.'}
        </EmptyState>
      ) : (
        <>
          {data.data.map((year) => {
            const closed = year.status === 'closed';
            return (
              <Card key={year.id} className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-lg font-semibold text-navy">{year.name}</h2>
                  <Badge tone={STATUS_TONE[year.status]}>
                    {ACADEMIC_YEAR_STATUS_LABELS[year.status]}
                  </Badge>
                  {year.isCurrent && <Badge tone="info">Année courante</Badge>}
                  <span className="text-sm text-muted">
                    du {frDate(year.startDate)} au {frDate(year.endDate)}
                  </span>
                  <div className="ml-auto flex flex-wrap gap-3 text-sm">
                    {canManage && !closed && (
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setYearForm(year)}
                      >
                        Modifier
                      </button>
                    )}
                    {canManage && year.status === 'preparation' && (
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setPending({ year, action: 'open' })}
                      >
                        Ouvrir
                      </button>
                    )}
                    {canManage && !closed && !year.isCurrent && (
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setPending({ year, action: 'set-current' })}
                      >
                        Désigner comme courante
                      </button>
                    )}
                    {canClose && year.status === 'open' && (
                      <button
                        type="button"
                        className="text-danger hover:underline"
                        onClick={() => setPending({ year, action: 'close' })}
                      >
                        Clôturer
                      </button>
                    )}
                    {canManage && !closed && !year.isCurrent && year.periods.length === 0 && (
                      <button
                        type="button"
                        className="text-danger hover:underline"
                        onClick={() => setPending({ year, action: 'delete' })}
                      >
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>

                {year.periods.length === 0 ? (
                  <p className="text-sm text-muted">Aucune période définie.</p>
                ) : (
                  <Table>
                    <THead>
                      <Tr>
                        <Th>Période</Th>
                        <Th>Type</Th>
                        <Th>Début</Th>
                        <Th>Fin</Th>
                        {canManage && !closed && <Th />}
                      </Tr>
                    </THead>
                    <tbody>
                      {year.periods.map((p) => (
                        <Tr key={p.id}>
                          <Td className="font-medium">{p.name}</Td>
                          <Td>{ACADEMIC_PERIOD_TYPE_LABELS[p.type]}</Td>
                          <Td>{frDate(p.startDate)}</Td>
                          <Td>{frDate(p.endDate)}</Td>
                          {canManage && !closed && (
                            <Td align="right">
                              <button
                                type="button"
                                className="mr-3 text-primary hover:underline"
                                onClick={() => setPeriodForm({ year, period: p })}
                              >
                                Modifier
                              </button>
                              <button
                                type="button"
                                className="text-danger hover:underline"
                                onClick={() => setDeletingPeriod(p)}
                              >
                                Supprimer
                              </button>
                            </Td>
                          )}
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                )}
                {canManage && !closed && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus className="size-4" />}
                    onClick={() => setPeriodForm({ year, period: null })}
                  >
                    Ajouter une période
                  </Button>
                )}
              </Card>
            );
          })}
          <Pagination meta={data.meta} onPage={setPage} unit="année(s)" />
        </>
      )}

      <Dialog
        open={yearForm !== null}
        onClose={() => setYearForm(null)}
        title={yearForm === 'new' ? 'Nouvelle année académique' : 'Modifier l’année'}
      >
        {yearForm !== null && (
          <EntityForm
            key={yearForm === 'new' ? 'new' : yearForm.id}
            initial={
              yearForm === 'new'
                ? { name: '', startDate: '', endDate: '' }
                : { name: yearForm.name, startDate: yearForm.startDate, endDate: yearForm.endDate }
            }
            path={yearForm === 'new' ? '/academic-years' : `/academic-years/${yearForm.id}`}
            method={yearForm === 'new' ? 'POST' : 'PATCH'}
            onCancel={() => setYearForm(null)}
            onSaved={() => {
              setYearForm(null);
              refresh();
            }}
            render={(form, set, err) => (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field
                    label="Nom *"
                    value={form.name}
                    placeholder="2026-2027"
                    onChange={(e) => set('name', e.target.value)}
                    error={fieldError(err, 'name')}
                  />
                </div>
                <Field
                  label="Début *"
                  type="date"
                  value={form.startDate}
                  onChange={(e) => set('startDate', e.target.value)}
                  error={fieldError(err, 'startDate')}
                />
                <Field
                  label="Fin *"
                  type="date"
                  value={form.endDate}
                  onChange={(e) => set('endDate', e.target.value)}
                  error={fieldError(err, 'endDate')}
                />
              </div>
            )}
          />
        )}
      </Dialog>

      <Dialog
        open={periodForm !== null}
        onClose={() => setPeriodForm(null)}
        title={
          periodForm?.period
            ? 'Modifier la période'
            : `Nouvelle période — ${periodForm?.year.name ?? ''}`
        }
      >
        {periodForm !== null && (
          <>
            <p className="text-sm text-muted">
              Comprise entre le {frDate(periodForm.year.startDate)} et le{' '}
              {frDate(periodForm.year.endDate)}.
            </p>
            <EntityForm
              key={periodForm.period?.id ?? 'new'}
              initial={
                periodForm.period
                  ? {
                      name: periodForm.period.name,
                      type: periodForm.period.type as string,
                      startDate: periodForm.period.startDate,
                      endDate: periodForm.period.endDate,
                    }
                  : { name: '', type: 'semester', startDate: '', endDate: '' }
              }
              path={
                periodForm.period
                  ? `/academic-periods/${periodForm.period.id}`
                  : `/academic-years/${periodForm.year.id}/periods`
              }
              method={periodForm.period ? 'PATCH' : 'POST'}
              onCancel={() => setPeriodForm(null)}
              onSaved={() => {
                setPeriodForm(null);
                reload();
              }}
              render={(form, set, err) => (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Nom *"
                    value={form.name}
                    placeholder="Semestre 1"
                    onChange={(e) => set('name', e.target.value)}
                    error={fieldError(err, 'name')}
                  />
                  <SelectField
                    label="Type *"
                    value={form.type}
                    onChange={(e) => set('type', e.target.value)}
                    error={fieldError(err, 'type')}
                  >
                    {ACADEMIC_PERIOD_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {ACADEMIC_PERIOD_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </SelectField>
                  <Field
                    label="Début *"
                    type="date"
                    min={periodForm.year.startDate}
                    max={periodForm.year.endDate}
                    value={form.startDate}
                    onChange={(e) => set('startDate', e.target.value)}
                    error={fieldError(err, 'startDate')}
                  />
                  <Field
                    label="Fin *"
                    type="date"
                    min={periodForm.year.startDate}
                    max={periodForm.year.endDate}
                    value={form.endDate}
                    onChange={(e) => set('endDate', e.target.value)}
                    error={fieldError(err, 'endDate')}
                  />
                </div>
              )}
            />
          </>
        )}
      </Dialog>

      <ConfirmDialog
        open={pending !== null}
        title={pending ? `${ACTION_TEXT[pending.action].title} ${pending.year.name}` : ''}
        message={pending ? ACTION_TEXT[pending.action].message : ''}
        confirmLabel={pending ? ACTION_TEXT[pending.action].confirm : ''}
        danger={pending ? ACTION_TEXT[pending.action].danger : false}
        loading={busy}
        error={actionError && <Alert tone="error">{actionError}</Alert>}
        onConfirm={() => void runAction()}
        onClose={() => {
          setPending(null);
          setActionError(null);
        }}
      />
      <ConfirmDialog
        open={deletingPeriod !== null}
        title={`Supprimer la période « ${deletingPeriod?.name ?? ''} »`}
        message="La période ne sera plus proposée."
        confirmLabel="Supprimer"
        danger
        loading={busy}
        error={actionError && <Alert tone="error">{actionError}</Alert>}
        onConfirm={() => void deletePeriod()}
        onClose={() => {
          setDeletingPeriod(null);
          setActionError(null);
        }}
      />
    </div>
  );
}
