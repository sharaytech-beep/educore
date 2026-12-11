'use client';

import {
  COURSE_TYPES,
  COURSE_TYPE_LABELS,
  type AssignmentDto,
  type ClassDto,
  type CourseType,
  type PaginatedResult,
} from '@educore/validation';
import { ClipboardList, Pencil, Plus, Square } from 'lucide-react';
import { useState } from 'react';
import { IconAction } from '@/components/institution/row-actions';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { formatHours, useSubjectOptions, useTeacherOptions } from './shared';

/** Affectations pédagogiques : enseignant × matière × classe × type, avec le suivi prévu / fait / restant. */
export function AssignmentsTable({ teacherId }: { teacherId?: string }) {
  const canManage = useCan('teachers.assignment.manage');
  const toast = useToast();
  const [includeEnded, setIncludeEnded] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AssignmentDto | null>(null);
  const [ending, setEnding] = useState<AssignmentDto | null>(null);
  const [endError, setEndError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  async function end() {
    if (!ending) return;
    setBusy(true);
    const result = await apiFetch(`/teaching-assignments/${ending.id}/end`, { method: 'POST' });
    setBusy(false);
    if (!result.ok) {
      setEndError(result.error);
      return;
    }
    toast.success('Affectation terminée.');
    setEnding(null);
    reload();
  }

  const columns: DataColumn<AssignmentDto>[] = [
    ...(teacherId
      ? []
      : [
          {
            key: 'teacher',
            header: 'Enseignant',
            render: (a: AssignmentDto) => (
              <span className="font-medium text-navy">{a.teacherName}</span>
            ),
          },
        ]),
    {
      key: 'subject',
      header: 'Matière',
      render: (a) => (
        <div>
          <p className="text-navy">{a.subjectName}</p>
          <p className="text-xs text-muted">
            {a.subjectCode} · {COURSE_TYPE_LABELS[a.courseType]}
          </p>
        </div>
      ),
    },
    {
      key: 'class',
      header: 'Classe',
      render: (a) => (
        <div>
          <p>{a.className}</p>
          <p className="text-xs text-muted">{a.academicYearName}</p>
        </div>
      ),
    },
    {
      key: 'volume',
      header: 'Fait / prévu',
      sortKey: 'plannedHours',
      render: (a) => {
        const pct = a.planned > 0 ? Math.min(100, Math.round((a.done / a.planned) * 100)) : 0;
        return (
          <div className="w-40">
            <p className="text-sm tabular-nums">
              {formatHours(a.done)} / {formatHours(a.planned)}
            </p>
            <div className="mt-1 h-1.5 rounded-full bg-slate-100" aria-hidden>
              <div className="h-1.5 rounded-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
            {a.pending > 0 && (
              <p className="mt-1 text-xs text-warning">{formatHours(a.pending)} à valider</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'remaining',
      header: 'Restant',
      align: 'right',
      render: (a) =>
        a.endedAt ? (
          <Badge>Terminée</Badge>
        ) : (
          <span className="tabular-nums">{formatHours(a.remaining)}</span>
        ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right' as const,
            render: (a: AssignmentDto) =>
              a.endedAt ? null : (
                <div className="flex justify-end gap-1">
                  <IconAction label="Modifier le volume prévu" onClick={() => setEditing(a)}>
                    <Pencil className="size-4" />
                  </IconAction>
                  <IconAction
                    label="Terminer l’affectation"
                    danger
                    onClick={() => {
                      setEndError(null);
                      setEnding(a);
                    }}
                  >
                    <Square className="size-4" />
                  </IconAction>
                </div>
              ),
          },
        ]
      : []),
  ];

  return (
    <>
      <DataTable<AssignmentDto>
        endpoint="/teaching-assignments"
        columns={columns}
        params={{ teacherId, includeEnded: includeEnded ? 'true' : undefined }}
        unit="affectation(s)"
        searchPlaceholder={teacherId ? undefined : 'Matière, classe, enseignant…'}
        reloadKey={reloadKey}
        actions={
          canManage && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              Nouvelle affectation
            </Button>
          )
        }
        filters={
          <CheckboxField
            label="Inclure les affectations terminées"
            checked={includeEnded}
            onChange={setIncludeEnded}
          />
        }
        empty={{
          icon: <ClipboardList className="size-5" />,
          title: 'Aucune affectation',
          description:
            'Une affectation donne à l’enseignant une matière dans une classe pour l’année, avec un volume horaire prévu. Elle ouvre son accès à la classe (appel, notes).',
        }}
      />
      {creating && (
        <AssignmentDialog
          teacherId={teacherId}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            reload();
          }}
        />
      )}
      {editing && (
        <PlannedHoursDialog
          assignment={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={ending !== null}
        title="Terminer l’affectation"
        message={
          ending &&
          `${ending.teacherName} n’aura plus accès à ${ending.className} pour ${ending.subjectName}. Les heures et l’historique sont conservés.`
        }
        confirmLabel="Terminer"
        danger
        loading={busy}
        error={endError && <Alert tone="error">{endError.message}</Alert>}
        onConfirm={() => void end()}
        onClose={() => setEnding(null)}
      />
    </>
  );
}

function AssignmentDialog({
  teacherId,
  onClose,
  onSaved,
}: {
  teacherId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const teachers = useTeacherOptions();
  const subjects = useSubjectOptions();
  const classes =
    useApi<PaginatedResult<ClassDto>>('/classes?pageSize=100&sort=name').data?.data ?? [];
  const [values, setValues] = useState({
    teacherId: teacherId ?? '',
    subjectId: '',
    classId: '',
    courseType: 'lecture' as CourseType,
    plannedHours: '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof values) => (value: string) =>
    setValues((v) => {
      const next = { ...v, [key]: value };
      if (key === 'subjectId' && !v.plannedHours) {
        const s = subjects.find((x) => x.id === value);
        if (s?.defaultHours) next.plannedHours = String(s.defaultHours);
      }
      return next;
    });

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch('/teaching-assignments', {
      body: {
        ...values,
        plannedHours: values.plannedHours === '' ? undefined : Number(values.plannedHours),
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Affectation enregistrée.');
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Nouvelle affectation">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {!teacherId && (
          <SelectField
            label="Enseignant *"
            value={values.teacherId}
            onChange={(e) => set('teacherId')(e.target.value)}
            error={fieldError(error, 'teacherId')}
          >
            <option value="">Choisir…</option>
            {teachers
              .filter((t) => !t.archivedAt)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.lastName} {t.firstName}
                </option>
              ))}
          </SelectField>
        )}
        <SelectField
          label="Matière *"
          value={values.subjectId}
          onChange={(e) => set('subjectId')(e.target.value)}
          error={fieldError(error, 'subjectId')}
        >
          <option value="">Choisir…</option>
          {subjects
            .filter((s) => !s.archivedAt)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
        </SelectField>
        <SelectField
          label="Classe *"
          value={values.classId}
          onChange={(e) => set('classId')(e.target.value)}
          error={fieldError(error, 'classId')}
        >
          <option value="">Choisir…</option>
          {classes
            .filter((c) => !c.archivedAt)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.academicYearName})
              </option>
            ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Type d’enseignement *"
            value={values.courseType}
            onChange={(e) => set('courseType')(e.target.value)}
          >
            {COURSE_TYPES.map((t) => (
              <option key={t} value={t}>
                {COURSE_TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
          <Field
            label="Volume prévu (heures) *"
            type="number"
            min={0}
            value={values.plannedHours}
            onChange={(e) => set('plannedHours')(e.target.value)}
            error={fieldError(error, 'plannedHours')}
          />
        </div>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Affecter
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function PlannedHoursDialog({
  assignment,
  onClose,
  onSaved,
}: {
  assignment: AssignmentDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [plannedHours, setPlannedHours] = useState(String(assignment.plannedHours));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/teaching-assignments/${assignment.id}`, {
      method: 'PATCH',
      body: { plannedHours: Number(plannedHours) },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Volume prévu enregistré.');
    onSaved();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Modifier : ${assignment.subjectName} — ${assignment.className}`}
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
          label="Volume prévu (heures) *"
          type="number"
          min={0}
          value={plannedHours}
          onChange={(e) => setPlannedHours(e.target.value)}
          error={fieldError(error, 'plannedHours')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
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
