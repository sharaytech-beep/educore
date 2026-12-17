'use client';

import {
  ASSESSMENT_TYPE_LABELS,
  GRADE_STATES,
  GRADE_STATE_LABELS,
  type AssessmentDto,
  type GradeCorrectionDto,
  type GradeImportResultDto,
  type GradeSheetDto,
  type GradeSheetStudent,
  type GradeState,
  type SaveGradesResultDto,
  type SubjectAverageDto,
  type UnitMarkDto,
} from '@educore/validation';
import {
  CheckCircle2,
  FileDown,
  FileUp,
  Lock,
  LockOpen,
  Pencil,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { AssessmentDialog, useAssignments } from './assessments';
import { AssessmentStatusBadge, fr, gradeText, parseGrade } from './shared';

const initials = (f: string, l: string) => `${l[0] ?? ''}${f[0] ?? ''}`.toUpperCase();

type Draft = { text: string; comment: string };
type RowState = 'saving' | 'saved' | { error: string };

/**
 * Grille de saisie d'une évaluation (type tableur) : Entrée ou flèches pour passer d'un étudiant à l'autre,
 * sauvegarde automatique après une courte pause, ABS (absent) et DISP (dispensé) distincts de 0. Une fois validée,
 * les notes sont verrouillées : toute modification passe par une demande de correction.
 */
export function GradeSheet({ assessmentId }: { assessmentId: string }) {
  const router = useRouter();
  const toast = useToast();
  const canManage = useCan('grades.assessment.manage');
  const { data, error, loading, reload, mutate } = useApi<GradeSheetDto>(
    `/assessments/${assessmentId}/sheet`,
  );
  const [drafts, setDraftState] = useState<Record<string, Draft>>({});
  // Copie synchrone des brouillons : la sauvegarde différée doit lire la dernière frappe.
  const draftsRef = useRef<Record<string, Draft>>({});
  const setDrafts = (fn: (prev: Record<string, Draft>) => Record<string, Draft>) => {
    draftsRef.current = fn(draftsRef.current);
    setDraftState(draftsRef.current);
  };
  const [rowState, setRowState] = useState<Record<string, RowState>>({});
  const dirty = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'validate' | 'delete' | null>(null);
  const [importing, setImporting] = useState(false);
  const [correcting, setCorrecting] = useState<GradeSheetStudent | null>(null);
  const assignments = useAssignments();

  // Les brouillons suivent la grille du serveur pour les lignes non modifiées.
  useEffect(() => {
    if (!data) return;
    setDrafts((prev) => {
      const next: Record<string, Draft> = {};
      for (const s of data.students) {
        next[s.studentId] =
          dirty.current.has(s.studentId) && prev[s.studentId]
            ? prev[s.studentId]!
            : { text: gradeText(s), comment: s.comment ?? '' };
      }
      return next;
    });
  }, [data]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  if (loading && !data) return <Loading label="Chargement de la grille…" />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const a = data.assessment;
  const levels = a.gradeScale.kind === 'levels';

  async function flush() {
    if (timer.current) clearTimeout(timer.current);
    const ids = [...dirty.current];
    if (ids.length === 0) return;
    const entries = [];
    const states: Record<string, RowState> = {};
    for (const id of ids) {
      const d = draftsRef.current[id] ?? { text: '', comment: '' };
      const parsed = parseGrade(d.text, levels);
      if (parsed.kind === 'invalid') {
        states[id] = { error: parsed.message };
        continue;
      }
      const original = data!.students.find((s) => s.studentId === id);
      if (parsed.kind === 'clear') {
        if (!original?.state) {
          states[id] = 'saved';
          dirty.current.delete(id);
          continue;
        }
        entries.push({ studentId: id, state: 'graded' as GradeState, clear: true });
      } else {
        entries.push({
          studentId: id,
          state: parsed.state,
          value: parsed.value ?? null,
          levelCode: parsed.levelCode ?? null,
          comment: d.comment || null,
        });
      }
      states[id] = 'saving';
    }
    setRowState((s) => ({ ...s, ...states }));
    if (entries.length === 0) return;
    for (const e of entries) dirty.current.delete(e.studentId);
    const result = await apiFetch<SaveGradesResultDto>(`/assessments/${assessmentId}/grades`, {
      method: 'PUT',
      body: { entries },
    });
    if (!result.ok) {
      const failed: Record<string, RowState> = {};
      for (const e of entries) {
        failed[e.studentId] = { error: result.error.message };
        dirty.current.add(e.studentId);
      }
      setRowState((s) => ({ ...s, ...failed }));
      return;
    }
    const done: Record<string, RowState> = {};
    for (const e of entries) done[e.studentId] = 'saved';
    for (const e of result.data.errors) done[e.studentId] = { error: e.message };
    setRowState((s) => ({ ...s, ...done }));
    mutate(result.data.sheet);
  }

  function change(studentId: string, patch: Partial<Draft>) {
    setDrafts((d) => ({
      ...d,
      [studentId]: { ...(d[studentId] ?? { text: '', comment: '' }), ...patch },
    }));
    dirty.current.add(studentId);
    setRowState((s) => {
      const next = { ...s };
      delete next[studentId];
      return next;
    });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 900);
  }

  function move(index: number, delta: number) {
    const next = inputs.current[index + delta];
    if (next) {
      next.focus();
      next.select();
    }
  }

  async function action(path: string, label: string, success: string) {
    await flush();
    setBusy(label);
    setActionError(null);
    const result = await apiFetch<AssessmentDto>(`/assessments/${assessmentId}/${path}`, {
      method: 'POST',
    });
    setBusy(null);
    setConfirm(null);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    toast.success(success);
    reload();
  }

  async function remove() {
    setBusy('delete');
    const result = await apiFetch(`/assessments/${assessmentId}`, { method: 'DELETE' });
    setBusy(null);
    if (!result.ok) {
      setActionError(result.error);
      setConfirm(null);
      return;
    }
    toast.success('Évaluation supprimée.');
    router.push('/notes');
  }

  async function exportXlsx() {
    await flush();
    const result = await downloadFile(`/assessments/${assessmentId}/grades/export`);
    if (!result.ok) toast.error(result.error.message);
  }

  const editable = data.canEnter;
  const pending = Object.values(rowState).some((s) => s === 'saving');

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-navy">{a.title}</h2>
              <AssessmentStatusBadge status={a.status} />
            </div>
            <p className="text-sm text-muted">
              {a.subjectName} · {a.className} · {ASSESSMENT_TYPE_LABELS[a.type]} ·{' '}
              {a.componentLabel ?? a.component}
              {a.date
                ? ` · ${new Date(`${a.date}T00:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC' })}`
                : ''}
            </p>
            <p className="mt-1 text-sm text-muted">
              Barème {a.gradeScale.label}
              {levels
                ? ` (${(a.gradeScale.levels ?? []).map((l) => `${l.code} = ${l.label}`).join(', ')})`
                : ''}{' '}
              · coefficient {fr(a.coefficient)} · {a.graded} note(s) sur {a.headcount}
              {a.examSessionName ? ` · ${a.examSessionName}` : ''}
            </p>
            {a.validatedAt && (
              <p className="mt-1 text-sm text-muted">
                Validée le {new Date(a.validatedAt).toLocaleDateString('fr-FR')}
                {a.validatedByName ? ` par ${a.validatedByName}` : ''} : notes verrouillées.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {canManage && (a.status === 'draft' || a.status === 'open') && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil className="size-4" />
                Modifier
              </Button>
            )}
            {canManage && (a.status === 'draft' || a.status === 'closed') && (
              <Button
                variant={a.status === 'draft' ? 'primary' : 'secondary'}
                loading={busy === 'open'}
                onClick={() =>
                  void action(
                    'open',
                    'open',
                    a.status === 'draft' ? 'Saisie ouverte.' : 'Saisie rouverte.',
                  )
                }
              >
                <LockOpen className="size-4" />
                {a.status === 'draft' ? 'Ouvrir la saisie' : 'Rouvrir la saisie'}
              </Button>
            )}
            {canManage && a.status === 'open' && (
              <Button
                variant="secondary"
                loading={busy === 'close'}
                onClick={() =>
                  void action('close', 'close', 'Saisie close : la direction peut valider.')
                }
              >
                <Lock className="size-4" />
                Clore la saisie
              </Button>
            )}
            {data.canValidate && (
              <Button onClick={() => setConfirm('validate')}>
                <ShieldCheck className="size-4" />
                Valider
              </Button>
            )}
            <Button variant="secondary" onClick={() => void exportXlsx()}>
              <FileDown className="size-4" />
              Excel
            </Button>
            {editable && (
              <Button variant="secondary" onClick={() => setImporting(true)}>
                <FileUp className="size-4" />
                Importer
              </Button>
            )}
            {canManage && a.status === 'draft' && a.graded === 0 && !a.examSessionId && (
              <Button
                variant="ghost"
                aria-label="Supprimer l’évaluation"
                onClick={() => setConfirm('delete')}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        </div>
        {actionError && (
          <div className="mt-3">
            <Alert tone="error">{actionError.message}</Alert>
          </div>
        )}
      </Card>

      <Card className="p-0 sm:p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-sm text-muted">
            {editable
              ? `Saisissez une note${levels ? ' (code du niveau)' : ''}, ABS (absent) ou DISP (dispensé). Entrée ou flèches : étudiant suivant. Enregistrement automatique.`
              : a.status === 'draft'
                ? 'Ouvrez la saisie pour que l’enseignant affecté saisisse les notes.'
                : a.status === 'validated'
                  ? 'Notes verrouillées.'
                  : 'Lecture seule.'}
          </p>
          <p className="text-sm text-muted" aria-live="polite">
            {pending ? 'Enregistrement…' : ''}
            {data.stats.count > 0 && !levels
              ? ` Moyenne ${fr(data.stats.mean)} · min ${fr(data.stats.min)} · max ${fr(data.stats.max)}`
              : ''}
          </p>
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase text-muted">
                <th className="px-4 py-2 font-medium">Étudiant</th>
                <th className="w-32 px-2 py-2 font-medium">Note</th>
                <th className="px-2 py-2 font-medium">Commentaire</th>
                <th className="w-40 px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {data.students.map((s, i) => {
                const d = drafts[s.studentId] ?? { text: gradeText(s), comment: s.comment ?? '' };
                const st = rowState[s.studentId];
                const rowEditable = editable && !s.locked;
                return (
                  <tr
                    key={s.studentId}
                    className="border-b border-line last:border-0"
                    data-testid="grade-row"
                  >
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3">
                        {s.hasPhoto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/v1/students/${s.studentId}/photo`}
                            alt=""
                            className="size-9 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-xs font-semibold text-primary">
                            {initials(s.firstName, s.lastName)}
                          </span>
                        )}
                        <div>
                          <p className="font-medium text-navy">
                            {s.lastName} {s.firstName}
                          </p>
                          <p className="text-xs text-muted">{s.matricule}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      {rowEditable ? (
                        <input
                          ref={(el) => {
                            inputs.current[i] = el;
                          }}
                          value={d.text}
                          inputMode={levels ? 'text' : 'decimal'}
                          aria-label={`Note de ${s.firstName} ${s.lastName}`}
                          aria-invalid={typeof st === 'object'}
                          onChange={(e) => change(s.studentId, { text: e.target.value })}
                          onBlur={() => void flush()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === 'ArrowDown') {
                              e.preventDefault();
                              move(i, 1);
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              move(i, -1);
                            }
                          }}
                          className={`h-10 w-24 rounded-lg border px-2 text-center font-medium text-navy focus:outline-none focus:ring-2 focus:ring-primary ${typeof st === 'object' ? 'border-danger' : 'border-line'}`}
                        />
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-navy">
                          {gradeText(s) || <span className="text-muted">—</span>}
                          {s.locked && (
                            <Lock className="size-3 text-muted" aria-label="Verrouillée" />
                          )}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      {rowEditable ? (
                        <input
                          value={d.comment}
                          aria-label={`Commentaire pour ${s.firstName} ${s.lastName}`}
                          onChange={(e) => change(s.studentId, { comment: e.target.value })}
                          onBlur={() => void flush()}
                          maxLength={300}
                          className="h-10 w-full min-w-40 rounded-lg border border-line px-2 text-navy focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      ) : (
                        <span className="text-muted">{s.comment}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {typeof st === 'object' ? (
                        <span className="text-xs text-danger">{st.error}</span>
                      ) : st === 'saved' ? (
                        <CheckCircle2
                          className="ml-auto size-4 text-success"
                          aria-label="Enregistrée"
                        />
                      ) : null}
                      {s.pendingCorrection && <Badge tone="warning">Correction demandée</Badge>}
                      {data.canRequestCorrection && s.locked && !s.pendingCorrection && (
                        <Button size="sm" variant="secondary" onClick={() => setCorrecting(s)}>
                          Corriger
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {data.students.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-muted">
            Aucun étudiant inscrit dans cette classe.
          </p>
        )}
      </Card>

      {a.status === 'validated' &&
        (a.subjectId ? (
          <SubjectAverages classId={a.classId} subjectId={a.subjectId} />
        ) : a.teachingUnitId ? (
          <UnitMarks classId={a.classId} teachingUnitId={a.teachingUnitId} />
        ) : null)}

      {editing && (
        <AssessmentDialog
          assessment={a}
          assignments={assignments}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            toast.success('Évaluation modifiée.');
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={confirm === 'validate'}
        title="Valider les notes"
        message="Les notes seront verrouillées et les moyennes de la matière recalculées. Une modification ultérieure passera par une demande de correction approuvée."
        confirmLabel="Valider et verrouiller"
        loading={busy === 'validate'}
        onConfirm={() => void action('validate', 'validate', 'Notes validées et verrouillées.')}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="Supprimer l’évaluation"
        message="Ce brouillon sans note sera supprimé."
        confirmLabel="Supprimer"
        danger
        loading={busy === 'delete'}
        onConfirm={() => void remove()}
        onClose={() => setConfirm(null)}
      />
      {importing && (
        <ImportDialog
          assessmentId={assessmentId}
          onClose={() => setImporting(false)}
          onDone={(res) => {
            setImporting(false);
            dirty.current.clear();
            mutate(res.sheet);
            toast.success(`${res.saved} note(s) importée(s).`);
          }}
        />
      )}
      {correcting && (
        <CorrectionDialog
          student={correcting}
          levels={levels}
          onClose={() => setCorrecting(null)}
          onDone={() => {
            setCorrecting(null);
            toast.success('Demande de correction envoyée à la direction.');
            reload();
          }}
        />
      )}
    </div>
  );
}

function ImportDialog({
  assessmentId,
  onClose,
  onDone,
}: {
  assessmentId: string;
  onClose: () => void;
  onDone: (res: GradeImportResultDto) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [report, setReport] = useState<GradeImportResultDto | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set('file', file);
    const result = await apiForm<GradeImportResultDto>(
      `/assessments/${assessmentId}/grades/import`,
      form,
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.data.errors.length > 0) setReport(result.data);
    else onDone(result.data);
  }

  return (
    <Dialog open onClose={onClose} title="Importer les notes (Excel)">
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Partez du fichier exporté (bouton Excel) : colonnes Matricule et Note obligatoires,
          Commentaire facultatif. Une note vide laisse la note actuelle.
        </p>
        <Field
          label="Fichier .xlsx *"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        {error && <Alert tone="error">{error.message}</Alert>}
        {report && (
          <Alert tone="warning">
            {report.saved} note(s) importée(s). Lignes non importées :
            <ul className="mt-1 list-disc pl-5">
              {report.errors.map((e) => (
                <li key={`${e.row}-${e.message}`}>
                  Ligne {e.row} : {e.message}
                </li>
              ))}
            </ul>
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          {report ? (
            <Button onClick={() => onDone(report)}>Fermer</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={onClose} disabled={busy}>
                Annuler
              </Button>
              <Button onClick={() => void submit()} loading={busy} disabled={!file}>
                Importer
              </Button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function CorrectionDialog({
  student,
  levels,
  onClose,
  onDone,
}: {
  student: GradeSheetStudent;
  levels: boolean;
  onClose: () => void;
  onDone: (c: GradeCorrectionDto) => void;
}) {
  const [state, setState] = useState<GradeState>('graded');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<GradeCorrectionDto>('/grade-corrections', {
      body: {
        gradeId: student.gradeId,
        state,
        ...(state === 'graded' ? (levels ? { levelCode: value } : { value }) : {}),
        reason,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone(result.data);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Demande de correction — ${student.lastName} ${student.firstName}`}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm text-muted">
          Note actuelle : <strong className="text-navy">{gradeText(student)}</strong>. La correction
          sera appliquée après approbation par la direction ; l’ancienne et la nouvelle note restent
          tracées.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Nouvelle situation *"
            value={state}
            onChange={(e) => setState(e.target.value as GradeState)}
          >
            {GRADE_STATES.map((s) => (
              <option key={s} value={s}>
                {GRADE_STATE_LABELS[s]}
              </option>
            ))}
          </SelectField>
          {state === 'graded' && (
            <Field
              label={levels ? 'Nouveau niveau *' : 'Nouvelle note *'}
              value={value}
              inputMode={levels ? 'text' : 'decimal'}
              onChange={(e) => setValue(e.target.value)}
              error={fieldError(error, 'value') ?? fieldError(error, 'levelCode')}
            />
          )}
        </div>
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
          <Button type="submit" loading={busy}>
            Envoyer la demande
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

const AVERAGE_STATUS: Record<
  SubjectAverageDto['status'],
  { label: string; tone: 'success' | 'danger' | 'neutral' }
> = {
  validated: { label: 'Acquise', tone: 'success' },
  failed: { label: 'Non acquise', tone: 'danger' },
  incomplete: { label: 'Incomplète', tone: 'neutral' },
};

/** Moyennes de la matière (évaluations validées), calculées par le moteur avec la règle de la formation. */
export function SubjectAverages({ classId, subjectId }: { classId: string; subjectId: string }) {
  const { data, error } = useApi<SubjectAverageDto[]>(
    `/subject-averages?classId=${classId}&subjectId=${subjectId}`,
  );
  if (error || !data || data.length === 0) return null;
  const keys = Object.keys(data[0]!.components);
  return (
    <Card className="space-y-3">
      <div>
        <h3 className="font-semibold text-navy">Moyennes de la matière</h3>
        <p className="text-sm text-muted">
          Calculées sur les évaluations validées avec la règle « {data[0]!.ruleName} » (version{' '}
          {data[0]!.ruleVersion}).
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase text-muted">
              <th className="py-2 pr-3 font-medium">Étudiant</th>
              {keys.map((k) => (
                <th key={k} className="px-2 py-2 text-right font-medium">
                  {k}
                </th>
              ))}
              <th className="px-2 py-2 text-right font-medium">Rattrapage</th>
              <th className="px-2 py-2 text-right font-medium">Moyenne</th>
              <th className="py-2 pl-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.studentId} className="border-b border-line last:border-0">
                <td className="py-2 pr-3">
                  <span className="font-medium text-navy">{r.studentName}</span>{' '}
                  <span className="text-xs text-muted">{r.matricule}</span>
                </td>
                {keys.map((k) => (
                  <td key={k} className="px-2 py-2 text-right">
                    {fr(r.components[k]) || '—'}
                  </td>
                ))}
                <td className="px-2 py-2 text-right">{fr(r.retake) || '—'}</td>
                <td className="px-2 py-2 text-right font-semibold text-navy">
                  {fr(r.average) || '—'}
                </td>
                <td className="py-2 pl-3">
                  <Badge tone={AVERAGE_STATUS[r.status].tone}>
                    {AVERAGE_STATUS[r.status].label}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** Notes d'UE (examen et rattrapage d'UE) calculées sur les évaluations d'UE validées. */
export function UnitMarks({
  classId,
  teachingUnitId,
}: {
  classId: string;
  teachingUnitId: string;
}) {
  const { data, error } = useApi<UnitMarkDto[]>(
    `/unit-marks?classId=${classId}&teachingUnitId=${teachingUnitId}`,
  );
  if (error || !data || data.length === 0) return null;
  const keys = Object.keys(data[0]!.components);
  return (
    <Card className="space-y-3">
      <div>
        <h3 className="font-semibold text-navy">Notes de l’UE</h3>
        <p className="text-sm text-muted">
          Calculées sur les évaluations d’UE validées avec la règle « {data[0]!.ruleName} » (version{' '}
          {data[0]!.ruleVersion}). La moyenne de l’UE est calculée à la délibération.
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase text-muted">
              <th className="py-2 pr-3 font-medium">Étudiant</th>
              {keys.map((k) => (
                <th key={k} className="px-2 py-2 text-right font-medium">
                  {k}
                </th>
              ))}
              <th className="px-2 py-2 text-right font-medium">Rattrapage</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.studentId} className="border-b border-line last:border-0">
                <td className="py-2 pr-3">
                  <span className="font-medium text-navy">{r.studentName}</span>{' '}
                  <span className="text-xs text-muted">{r.matricule}</span>
                </td>
                {keys.map((k) => (
                  <td key={k} className="px-2 py-2 text-right">
                    {fr(r.components[k]) || '—'}
                  </td>
                ))}
                <td className="px-2 py-2 text-right">{fr(r.retake) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
