'use client';

import {
  EXAM_SESSION_KINDS,
  EXAM_SESSION_KIND_LABELS,
  type AcademicYearDto,
  type AssessmentComponentsDto,
  type ExamCandidateDto,
  type ExamSessionDetail,
  type ExamSessionDto,
  type PaginatedResult,
  type RoomDto,
  type TeacherSummaryDto,
} from '@educore/validation';
import { CalendarRange, FileDown, Plus, ScrollText, UserCheck, Users } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { useAssignments, useScales } from './assessments';
import { AssessmentStatusBadge } from './shared';

/** Sessions d'examen de l'année de travail. */
export function ExamSessionsList() {
  const toast = useToast();
  const canManage = useCan('grades.exam_session.manage');
  const { data, error, loading, reload } = useApi<ExamSessionDto[]>('/exam-sessions');
  const [creating, setCreating] = useState(false);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Nouvelle session
          </Button>
        </div>
      )}
      {!data || data.length === 0 ? (
        <EmptyState icon={<ScrollText className="size-5" />} title="Aucune session d’examen">
          Une session (normale ou de rattrapage) regroupe les épreuves planifiées, leurs salles,
          leurs surveillants et la liste des candidats.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((s) => (
            <Link key={s.id} href={`/notes/examens/${s.id}`} className="block">
              <Card className="h-full transition hover:border-primary">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-navy">{s.name}</p>
                    <p className="text-sm text-muted">
                      {EXAM_SESSION_KIND_LABELS[s.kind]}
                      {s.academicPeriodName ? ` · ${s.academicPeriodName}` : ''}
                    </p>
                  </div>
                  <Badge tone={s.status === 'closed' ? 'neutral' : 'info'}>
                    {s.status === 'closed' ? 'Close' : 'Planifiée'}
                  </Badge>
                </div>
                <p className="mt-3 flex items-center gap-2 text-sm text-muted">
                  <CalendarRange className="size-4" aria-hidden />
                  <DateDisplay value={s.startDate} /> → <DateDisplay value={s.endDate} />
                </p>
                <p className="mt-1 text-sm text-muted">
                  {s.papers} épreuve(s) · {s.candidates} candidat(s)
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
      {creating && (
        <SessionDialog
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            toast.success('Session créée.');
            reload();
          }}
        />
      )}
    </div>
  );
}

function SessionDialog({
  session,
  onClose,
  onSaved,
}: {
  session?: ExamSessionDto;
  onClose: () => void;
  onSaved: (s: ExamSessionDetail) => void;
}) {
  const year = useApi<{ selected: { id: string } | null }>('/academic-years/options').data
    ?.selected;
  const periods =
    useApi<AcademicYearDto>(year ? `/academic-years/${year.id}` : null).data?.periods ?? [];
  const [form, setForm] = useState({
    name: session?.name ?? '',
    kind: session?.kind ?? 'normal',
    academicPeriodId: session?.academicPeriodId ?? '',
    startDate: session?.startDate ?? '',
    endDate: session?.endDate ?? '',
    excludeUnpaid: session?.excludeUnpaid ?? false,
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<ExamSessionDetail>(
      session ? `/exam-sessions/${session.id}` : '/exam-sessions',
      {
        method: session ? 'PUT' : 'POST',
        body: { ...form, academicPeriodId: form.academicPeriodId || null },
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={session ? 'Modifier la session' : 'Nouvelle session d’examen'}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Nom *"
          value={form.name}
          onChange={(e) => set({ name: e.target.value })}
          error={fieldError(error, 'name')}
          placeholder="Examens du semestre 1"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Type *"
            value={form.kind}
            onChange={(e) => set({ kind: e.target.value as typeof form.kind })}
          >
            {EXAM_SESSION_KINDS.map((k) => (
              <option key={k} value={k}>
                {EXAM_SESSION_KIND_LABELS[k]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Période"
            value={form.academicPeriodId}
            onChange={(e) => set({ academicPeriodId: e.target.value })}
          >
            <option value="">—</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <Field
            label="Du *"
            type="date"
            value={form.startDate}
            onChange={(e) => set({ startDate: e.target.value })}
            error={fieldError(error, 'startDate')}
          />
          <Field
            label="Au *"
            type="date"
            value={form.endDate}
            onChange={(e) => set({ endDate: e.target.value })}
            error={fieldError(error, 'endDate')}
          />
        </div>
        <CheckboxField
          label="Exclure les étudiants non à jour de paiement (disponible avec le module Finances)"
          checked={form.excludeUnpaid}
          onChange={(v) => set({ excludeUnpaid: v })}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            {session ? 'Enregistrer' : 'Créer'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Détail d'une session : épreuves (planning, salle, surveillants), candidats, émargement, convocations. */
export function ExamSessionView({ sessionId }: { sessionId: string }) {
  const toast = useToast();
  const canManage = useCan('grades.exam_session.manage');
  const { data, error, loading, reload, mutate } = useApi<ExamSessionDetail>(
    `/exam-sessions/${sessionId}`,
  );
  const candidates = useApi<ExamCandidateDto[]>(`/exam-sessions/${sessionId}/candidates`);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [excluding, setExcluding] = useState<ExamCandidateDto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const open = data.status !== 'closed' && canManage;

  async function run(
    key: string,
    fn: () => Promise<{ ok: boolean; error?: ApiError }>,
    success: string,
  ) {
    setBusy(key);
    setActionError(null);
    const result = await fn();
    setBusy(null);
    if (!result.ok) {
      setActionError(result.error ?? null);
      return;
    }
    toast.success(success);
    reload();
    candidates.reload();
  }

  async function pdf(path: string) {
    const result = await downloadFile(path);
    if (!result.ok) toast.error(result.error.message);
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-navy">{data.name}</h2>
              <Badge tone={data.status === 'closed' ? 'neutral' : 'info'}>
                {data.status === 'closed' ? 'Close' : 'Planifiée'}
              </Badge>
            </div>
            <p className="text-sm text-muted">
              {EXAM_SESSION_KIND_LABELS[data.kind]}
              {data.academicPeriodName ? ` · ${data.academicPeriodName}` : ''} · du{' '}
              <DateDisplay value={data.startDate} /> au <DateDisplay value={data.endDate} />
            </p>
            {data.excludeUnpaid && (
              <p className="mt-1 text-xs text-muted">
                Exclusion des non à jour de paiement demandée : elle s’appliquera avec le module
                Finances.
              </p>
            )}
          </div>
          {open && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Modifier
              </Button>
              <Button
                variant="secondary"
                loading={busy === 'close'}
                onClick={() =>
                  void run(
                    'close',
                    () => apiFetch(`/exam-sessions/${sessionId}/close`, { method: 'POST' }),
                    'Session close.',
                  )
                }
              >
                Clore la session
              </Button>
            </div>
          )}
        </div>
        {actionError && (
          <div className="mt-3">
            <Alert tone="error">{actionError.message}</Alert>
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-navy">Épreuves</h3>
          {open && (
            <Button onClick={() => setAdding(true)}>
              <Plus className="size-4" />
              Ajouter une épreuve
            </Button>
          )}
        </div>
        {data.paperList.length === 0 ? (
          <p className="text-sm text-muted">Aucune épreuve planifiée.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.paperList.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <Link
                    href={`/notes/evaluation/${p.assessmentId}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {p.subjectName}
                  </Link>
                  <span className="ml-2 text-sm text-muted">{p.className}</span>
                  <p className="text-sm text-muted">
                    <DateDisplay value={p.date} /> · {p.startTime}–{p.endTime}
                    {p.roomName ? ` · ${p.roomName}` : ''}
                    {p.supervisors.length
                      ? ` · Surveillance : ${p.supervisors.map((s) => s.name).join(', ')}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted">{p.candidates} candidat(s)</span>
                  <AssessmentStatusBadge status={p.assessmentStatus} />
                  {canManage && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void pdf(`/exam-papers/${p.id}/attendance-sheet.pdf`)}
                    >
                      <FileDown className="size-4" />
                      Émargement
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold text-navy">
            <Users className="size-4" aria-hidden />
            Candidats ({data.candidates})
          </h3>
          <div className="flex flex-wrap gap-2">
            {open && (
              <Button
                variant="secondary"
                loading={busy === 'generate'}
                onClick={() =>
                  void run(
                    'generate',
                    () =>
                      apiFetch(`/exam-sessions/${sessionId}/candidates/generate`, {
                        method: 'POST',
                      }),
                    'Liste des candidats mise à jour.',
                  )
                }
              >
                <UserCheck className="size-4" />
                Générer la liste
              </Button>
            )}
            {canManage && data.candidates > 0 && (
              <Button
                variant="secondary"
                onClick={() => void pdf(`/exam-sessions/${sessionId}/convocations.pdf`)}
              >
                <FileDown className="size-4" />
                Convocations
              </Button>
            )}
          </div>
        </div>
        {(candidates.data ?? []).length === 0 ? (
          <p className="text-sm text-muted">
            Ajoutez les épreuves, puis générez la liste : les étudiants inscrits dans les classes
            concernées deviennent candidats.
          </p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase text-muted">
                  <th className="py-2 pr-3 font-medium">Candidat</th>
                  <th className="px-2 py-2 font-medium">Classe</th>
                  <th className="px-2 py-2 font-medium">Situation</th>
                  <th className="py-2 pl-3" />
                </tr>
              </thead>
              <tbody>
                {candidates.data!.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-0">
                    <td className="py-2 pr-3">
                      <span className="font-medium text-navy">
                        {c.lastName} {c.firstName}
                      </span>{' '}
                      <span className="text-xs text-muted">{c.matricule}</span>
                    </td>
                    <td className="px-2 py-2">{c.className}</td>
                    <td className="px-2 py-2">
                      {c.excluded ? (
                        <span>
                          <Badge tone="danger">Exclu</Badge>{' '}
                          <span className="text-xs text-muted">{c.exclusionReason}</span>
                        </span>
                      ) : (
                        <Badge tone="success">Convoqué</Badge>
                      )}
                    </td>
                    <td className="py-2 pl-3 text-right">
                      {open &&
                        (c.excluded ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void run(
                                `inc-${c.id}`,
                                () =>
                                  apiFetch(`/exam-candidates/${c.id}/include`, { method: 'POST' }),
                                'Candidat réintégré.',
                              )
                            }
                          >
                            Réintégrer
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => setExcluding(c)}>
                            Exclure
                          </Button>
                        ))}
                      {canManage && !c.excluded && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Convocation de ${c.firstName} ${c.lastName}`}
                          onClick={() =>
                            void pdf(
                              `/exam-sessions/${sessionId}/convocations.pdf?candidateId=${c.id}`,
                            )
                          }
                        >
                          <FileDown className="size-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {adding && (
        <PaperDialog
          session={data}
          onClose={() => setAdding(false)}
          onSaved={(s) => {
            setAdding(false);
            mutate(s);
            toast.success('Épreuve planifiée.');
          }}
        />
      )}
      {editing && (
        <SessionDialog
          session={data}
          onClose={() => setEditing(false)}
          onSaved={(s) => {
            setEditing(false);
            mutate(s);
            toast.success('Session modifiée.');
          }}
        />
      )}
      {excluding && (
        <ExcludeDialog
          candidate={excluding}
          onClose={() => setExcluding(null)}
          onDone={() => {
            setExcluding(null);
            toast.success('Candidat exclu.');
            reload();
            candidates.reload();
          }}
        />
      )}
    </div>
  );
}

function PaperDialog({
  session,
  onClose,
  onSaved,
}: {
  session: ExamSessionDetail;
  onClose: () => void;
  onSaved: (s: ExamSessionDetail) => void;
}) {
  const assignments = useAssignments();
  const scales = useScales();
  const rooms = useApi<PaginatedResult<RoomDto>>('/rooms?pageSize=100').data?.data ?? [];
  const teachers =
    useApi<PaginatedResult<TeacherSummaryDto>>('/teachers?pageSize=100&sort=lastName').data?.data ??
    [];
  const yearAssignments = useMemo(
    () => assignments.filter((a) => a.academicYearId === session.academicYearId),
    [assignments, session.academicYearId],
  );
  const classes = useMemo(
    () =>
      [...new Map(yearAssignments.map((a) => [a.classId, a.className])).entries()]
        .map(([id, name]) => ({ id, name }))
        .sort((x, y) => x.name.localeCompare(y.name, 'fr')),
    [yearAssignments],
  );
  const [form, setForm] = useState({
    classId: '',
    // Cible : « s:<matière> » ou « u:<UE> » (examen d'UE, D-52).
    target: '',
    component: '',
    gradeScaleId: '',
    coefficient: '1',
    date: session.startDate,
    startTime: '08:00',
    endTime: '10:00',
    roomId: '',
    supervisorIds: [] as string[],
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const subjects = useMemo(
    () =>
      [
        ...new Map(
          yearAssignments
            .filter((a) => a.classId === form.classId)
            .map((a) => [a.subjectId, { id: a.subjectId, label: a.subjectName }]),
        ).values(),
      ].sort((x, y) => x.label.localeCompare(y.label, 'fr')),
    [yearAssignments, form.classId],
  );
  const components = useApi<AssessmentComponentsDto>(
    form.classId ? `/assessments/components?classId=${form.classId}` : null,
  ).data;
  const unitTarget = form.target.startsWith('u:');
  const hasUnitComponents = (components?.components ?? []).some((c) => c.level === 'unit');
  const levelComponents = (components?.components ?? []).filter(
    (c) => c.level === (unitTarget ? 'unit' : 'subject'),
  );
  const component =
    (levelComponents.some((c) => c.key === form.component) ? form.component : '') ||
    levelComponents.find((c) => c.key === 'exam')?.key ||
    levelComponents.at(-1)?.key ||
    '';
  const scaleId = form.gradeScaleId || scales.find((s) => s.label === '/20')?.id || '';
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<ExamSessionDetail>(`/exam-sessions/${session.id}/papers`, {
      body: {
        classId: form.classId || undefined,
        ...(unitTarget
          ? { teachingUnitId: form.target.slice(2) }
          : { subjectId: form.target.slice(2) || undefined }),
        component,
        gradeScaleId: scaleId,
        coefficient: form.coefficient,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        roomId: form.roomId || null,
        supervisorIds: form.supervisorIds,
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
    <Dialog open onClose={onClose} title="Ajouter une épreuve">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Classe *"
            value={form.classId}
            onChange={(e) => set({ classId: e.target.value, target: '', component: '' })}
            error={fieldError(error, 'classId')}
          >
            <option value="">Choisir…</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Porte sur *"
            value={form.target}
            onChange={(e) => set({ target: e.target.value, component: '' })}
            disabled={!form.classId}
            error={fieldError(error, 'subjectId') ?? fieldError(error, 'teachingUnitId')}
          >
            <option value="">Choisir…</option>
            <optgroup label="Matières">
              {subjects.map((m) => (
                <option key={m.id} value={`s:${m.id}`}>
                  {m.label}
                </option>
              ))}
            </optgroup>
            {hasUnitComponents && (
              <optgroup label="Examen d’UE">
                {(components?.units ?? []).map((u) => (
                  <option key={u.id} value={`u:${u.id}`}>
                    UE {u.code} — {u.name}
                  </option>
                ))}
              </optgroup>
            )}
          </SelectField>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Composante *"
            value={component}
            onChange={(e) => set({ component: e.target.value })}
            error={fieldError(error, 'component')}
          >
            {levelComponents.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Barème *"
            value={scaleId}
            onChange={(e) => set({ gradeScaleId: e.target.value })}
            error={fieldError(error, 'gradeScaleId')}
          >
            <option value="">Choisir…</option>
            {scales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.label})
              </option>
            ))}
          </SelectField>
          <Field
            label="Coefficient *"
            inputMode="decimal"
            value={form.coefficient}
            onChange={(e) => set({ coefficient: e.target.value })}
            error={fieldError(error, 'coefficient')}
          />
          <Field
            label="Date *"
            type="date"
            value={form.date}
            min={session.startDate}
            max={session.endDate}
            onChange={(e) => set({ date: e.target.value })}
            error={fieldError(error, 'date')}
          />
          <Field
            label="Début *"
            type="time"
            value={form.startTime}
            onChange={(e) => set({ startTime: e.target.value })}
            error={fieldError(error, 'startTime')}
          />
          <Field
            label="Fin *"
            type="time"
            value={form.endTime}
            onChange={(e) => set({ endTime: e.target.value })}
            error={fieldError(error, 'endTime')}
          />
        </div>
        <SelectField
          label="Salle"
          value={form.roomId}
          onChange={(e) => set({ roomId: e.target.value })}
        >
          <option value="">—</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.building ? ` (${r.building})` : ''}
            </option>
          ))}
        </SelectField>
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-navy">Surveillants</legend>
          <div className="grid max-h-40 gap-1 overflow-y-auto rounded-lg border border-line p-2 sm:grid-cols-2">
            {teachers.map((t) => (
              <CheckboxField
                key={t.id}
                label={t.fullName}
                checked={form.supervisorIds.includes(t.id)}
                onChange={(v) =>
                  set({
                    supervisorIds: v
                      ? [...form.supervisorIds, t.id]
                      : form.supervisorIds.filter((id) => id !== t.id),
                  })
                }
              />
            ))}
            {teachers.length === 0 && <p className="text-sm text-muted">Aucun enseignant.</p>}
          </div>
        </fieldset>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Planifier
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ExcludeDialog({
  candidate,
  onClose,
  onDone,
}: {
  candidate: ExamCandidateDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/exam-candidates/${candidate.id}/exclude`, { body: { reason } });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone();
  }

  return (
    <Dialog open onClose={onClose} title={`Exclure ${candidate.firstName} ${candidate.lastName}`}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <TextArea
          label="Motif *"
          value={reason}
          onChange={setReason}
          rows={2}
          error={fieldError(error, 'reason')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" variant="danger" loading={busy}>
            Exclure
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
