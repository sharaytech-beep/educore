'use client';

import {
  DELIBERATION_SESSIONS,
  DELIBERATION_SESSION_LABELS,
  DELIBERATION_STATUS_LABELS,
  type AssessmentComponentsDto,
  type ClassDto,
  type DeliberationDetail,
  type DeliberationDto,
  type DeliberationStatus,
  type PaginatedResult,
} from '@educore/validation';
import { FileSpreadsheet, Gavel, Plus, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

const STATUS_TONE: Record<DeliberationStatus, 'neutral' | 'info' | 'success' | 'warning'> = {
  entry: 'neutral',
  verification: 'neutral',
  entry_closed: 'info',
  computed: 'info',
  prepared: 'info',
  jury: 'warning',
  decided: 'warning',
  validated: 'success',
  published: 'success',
};

export function DeliberationStatusBadge({ status }: { status: DeliberationStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{DELIBERATION_STATUS_LABELS[status]}</Badge>;
}

/** Délibérations de l'année de travail, par classe. */
export function DeliberationsList() {
  const router = useRouter();
  const canManage = useCan('deliberations.deliberation.manage');
  const canImport = useCan('deliberations.history.import');
  const [classId, setClassId] = useState('');
  const classes =
    useApi<PaginatedResult<ClassDto>>('/classes?pageSize=100&sort=name').data?.data ?? [];
  const { data, error, loading, reload } = useApi<PaginatedResult<DeliberationDto>>(
    `/deliberations?pageSize=100${classId ? `&classId=${classId}` : ''}`,
  );
  const [creating, setCreating] = useState(false);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  const rows = data?.data ?? [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-64">
          <SelectField label="Classe" value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">Toutes les classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        {(canManage || canImport) && (
          <div className="flex gap-2">
            {canImport && (
              <Link href="/deliberations/import">
                <Button variant="secondary">
                  <FileSpreadsheet className="size-4" />
                  Importer une promotion
                </Button>
              </Link>
            )}
            {canManage && (
              <Link href="/deliberations/reglages">
                <Button variant="secondary">
                  <Settings2 className="size-4" />
                  Réglages et relevés
                </Button>
              </Link>
            )}
            {canManage && (
              <Button onClick={() => setCreating(true)}>
                <Plus className="size-4" />
                Nouvelle délibération
              </Button>
            )}
          </div>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={<Gavel className="size-5" />} title="Aucune délibération">
          Une délibération réunit les notes validées d’une classe pour une période (ou l’année),
          calcule les résultats avec la règle de la formation et les soumet au jury.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((d) => (
            <Link key={d.id} href={`/deliberations/${d.id}`} className="block">
              <Card className="h-full transition hover:border-primary">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-navy">{d.className}</p>
                    <p className="text-sm text-muted">{d.title}</p>
                  </div>
                  <DeliberationStatusBadge status={d.status} />
                </div>
                <p className="mt-3 text-sm text-muted">
                  {d.results > 0 ? `${d.results} étudiant(s)` : 'Résultats non calculés'}
                  {d.meetingAt && (
                    <>
                      {' · jury le '}
                      <DateDisplay value={d.meetingAt.slice(0, 10)} />
                    </>
                  )}
                </p>
                {d.reopenCount > 0 && (
                  <p className="mt-1 text-xs text-warning">Rouverte {d.reopenCount} fois</p>
                )}
              </Card>
            </Link>
          ))}
        </div>
      )}
      {creating && (
        <CreateDialog
          classes={classes}
          onClose={() => setCreating(false)}
          onSaved={(d) => router.push(`/deliberations/${d.id}`)}
        />
      )}
    </div>
  );
}

function CreateDialog({
  classes,
  onClose,
  onSaved,
}: {
  classes: ClassDto[];
  onClose: () => void;
  onSaved: (d: DeliberationDetail) => void;
}) {
  const [form, setForm] = useState({
    classId: '',
    kind: 'period' as 'period' | 'year',
    periodIndex: '',
    session: 'normal' as 'normal' | 'retake',
    title: '',
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const units = useApi<AssessmentComponentsDto>(
    form.classId ? `/assessments/components?classId=${form.classId}` : null,
  ).data?.units;
  const periods = useMemo(
    () => [...new Set((units ?? []).map((u) => u.periodIndex))].sort((a, b) => a - b),
    [units],
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<DeliberationDetail>('/deliberations', {
      method: 'POST',
      body: {
        classId: form.classId,
        kind: form.kind,
        periodIndex: form.kind === 'period' ? Number(form.periodIndex) || undefined : undefined,
        session: form.session,
        title: form.title || undefined,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  return (
    <Dialog open onClose={onClose} title="Nouvelle délibération">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SelectField
          label="Classe *"
          value={form.classId}
          onChange={(e) => set({ classId: e.target.value, periodIndex: '' })}
          error={fieldError(error, 'classId')}
        >
          <option value="">Choisir…</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Délibération *"
            value={form.kind}
            onChange={(e) => set({ kind: e.target.value as typeof form.kind })}
          >
            <option value="period">De période</option>
            <option value="year">Annuelle</option>
          </SelectField>
          {form.kind === 'period' && (
            <SelectField
              label="Période *"
              value={form.periodIndex}
              onChange={(e) => set({ periodIndex: e.target.value })}
              error={fieldError(error, 'periodIndex')}
              disabled={!form.classId}
            >
              <option value="">Choisir…</option>
              {periods.map((p) => (
                <option key={p} value={p}>
                  Période {p}
                </option>
              ))}
            </SelectField>
          )}
          <SelectField
            label="Session *"
            value={form.session}
            onChange={(e) => set({ session: e.target.value as typeof form.session })}
          >
            {DELIBERATION_SESSIONS.map((s) => (
              <option key={s} value={s}>
                {DELIBERATION_SESSION_LABELS[s]}
              </option>
            ))}
          </SelectField>
        </div>
        <Field
          label="Intitulé"
          value={form.title}
          onChange={(e) => set({ title: e.target.value })}
          error={fieldError(error, 'title')}
          hint="Par défaut : période et session (« Semestre 1 — session normale »)."
        />
        {form.classId && periods.length === 0 && (
          <Alert tone="warning">
            La maquette de cette classe n’a pas d’UE : créez-la d’abord (Académique → Maquettes).
          </Alert>
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Créer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
