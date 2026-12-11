'use client';

import {
  ASSESSMENT_STATUSES,
  ASSESSMENT_STATUS_LABELS,
  ASSESSMENT_TYPES,
  ASSESSMENT_TYPE_LABELS,
  type AcademicYearDto,
  type AssessmentComponentsDto,
  type AssessmentDto,
  type AssignmentDto,
  type GradeScaleDto,
  type PaginatedResult,
} from '@educore/validation';
import { ClipboardList, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { AssessmentStatusBadge, fr } from './shared';

/** Liste des évaluations : « mes évaluations » de l'enseignant ou toutes (direction), avec filtres serveur. */
export function AssessmentsTable({ mine }: { mine: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const canManage = useCan('grades.assessment.manage');
  const [status, setStatus] = useState('');
  const [classId, setClassId] = useState('');
  const [creating, setCreating] = useState(false);
  const assignments = useAssignments();
  const classes = useMemo(
    () =>
      [...new Map(assignments.map((a) => [a.classId, a.className])).entries()].sort((x, y) =>
        x[1].localeCompare(y[1], 'fr'),
      ),
    [assignments],
  );

  const columns: DataColumn<AssessmentDto>[] = [
    {
      key: 'title',
      header: 'Évaluation',
      sortKey: 'title',
      render: (a) => (
        <div>
          <p className="font-medium text-navy">{a.title}</p>
          <p className="text-xs text-muted">
            {ASSESSMENT_TYPE_LABELS[a.type]} · {a.componentLabel ?? a.component}
            {a.examSessionName ? ` · ${a.examSessionName}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'class',
      header: 'Classe · matière',
      render: (a) => (
        <div>
          <p>{a.subjectName}</p>
          <p className="text-xs text-muted">{a.className}</p>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      sortKey: 'date',
      render: (a) => (a.date ? <DateDisplay value={a.date} /> : '—'),
    },
    {
      key: 'scale',
      header: 'Barème · coef.',
      render: (a) => (
        <span>
          {a.gradeScale.label} · {fr(a.coefficient)}
        </span>
      ),
    },
    {
      key: 'progress',
      header: 'Notes',
      align: 'right',
      render: (a) => (
        <span className={a.graded >= a.headcount && a.headcount > 0 ? 'text-success' : ''}>
          {a.graded} / {a.headcount}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Statut',
      sortKey: 'status',
      render: (a) => <AssessmentStatusBadge status={a.status} />,
    },
  ];

  return (
    <>
      <DataTable<AssessmentDto>
        endpoint="/assessments"
        columns={columns}
        params={{
          mine: mine ? 'true' : undefined,
          status: status || undefined,
          classId: classId || undefined,
        }}
        unit="évaluation(s)"
        searchPlaceholder="Rechercher une évaluation…"
        defaultSort="-date"
        onRowClick={(a) => router.push(`/notes/evaluation/${a.id}`)}
        actions={
          canManage ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              Nouvelle évaluation
            </Button>
          ) : undefined
        }
        filters={
          <>
            <div className="w-48">
              <SelectField
                label="Classe"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">Toutes</option>
                {classes.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="w-44">
              <SelectField
                label="Statut"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">Tous</option>
                {ASSESSMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {ASSESSMENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </SelectField>
            </div>
          </>
        }
        empty={{
          icon: <ClipboardList className="size-5" />,
          title: mine ? 'Aucune évaluation à saisir' : 'Aucune évaluation',
          description:
            'Créez une évaluation (devoir, interrogation, examen…) pour une matière de vos classes, ouvrez la saisie, puis saisissez les notes.',
        }}
      />
      {creating && (
        <AssessmentDialog
          assignments={assignments}
          onClose={() => setCreating(false)}
          onSaved={(a) => {
            toast.success('Évaluation créée.');
            setCreating(false);
            router.push(`/notes/evaluation/${a.id}`);
          }}
        />
      )}
    </>
  );
}

/** Affectations en cours (classe et matière) : l'enseignant les siennes, la direction toutes. */
export function useAssignments(): AssignmentDto[] {
  return (
    useApi<PaginatedResult<AssignmentDto>>('/teaching-assignments?pageSize=100').data?.data ?? []
  );
}

export function useScales(): GradeScaleDto[] {
  return useApi<GradeScaleDto[]>('/grade-scales').data ?? [];
}

/** Création ou modification d'une évaluation. */
export function AssessmentDialog({
  assessment,
  assignments,
  onClose,
  onSaved,
}: {
  assessment?: AssessmentDto;
  assignments: AssignmentDto[];
  onClose: () => void;
  onSaved: (a: AssessmentDto) => void;
}) {
  const scales = useScales();
  const classes = useMemo(
    () =>
      [
        ...new Map(
          assignments.map((a) => [
            a.classId,
            { classId: a.classId, label: a.className, yearId: a.academicYearId },
          ]),
        ).values(),
      ].sort((x, y) => x.label.localeCompare(y.label, 'fr')),
    [assignments],
  );
  const [classChoice, setClassChoice] = useState(assessment?.classId ?? '');
  const chosen = classes.find((c) => c.classId === classChoice);
  const classId = assessment?.classId ?? chosen?.classId ?? '';
  const components = useApi<AssessmentComponentsDto>(
    classId ? `/assessments/components?classId=${classId}` : null,
  ).data;
  // Cible : une matière affectée (« s:… ») ou une UE de la maquette (« u:… », examen d'UE, D-52).
  const [target, setTarget] = useState(
    assessment
      ? assessment.teachingUnitId
        ? `u:${assessment.teachingUnitId}`
        : `s:${assessment.subjectId}`
      : '',
  );
  const subjects = useMemo(
    () =>
      [
        ...new Map(
          assignments
            .filter((a) => a.classId === classId)
            .map((a) => [a.subjectId, { id: a.subjectId, label: a.subjectName }]),
        ).values(),
      ].sort((x, y) => x.label.localeCompare(y.label, 'fr')),
    [assignments, classId],
  );
  const hasUnitComponents = (components?.components ?? []).some((c) => c.level === 'unit');
  const level = target.startsWith('u:') ? 'unit' : 'subject';
  const levelComponents = (components?.components ?? []).filter((c) => c.level === level);
  const yearId = assessment?.academicYearId ?? chosen?.yearId;
  const periods =
    useApi<AcademicYearDto>(yearId ? `/academic-years/${yearId}` : null).data?.periods ?? [];
  const [form, setForm] = useState({
    title: assessment?.title ?? '',
    type: assessment?.type ?? 'homework',
    component: assessment?.component ?? '',
    gradeScaleId: assessment?.gradeScale.id ?? '',
    coefficient: fr(assessment?.coefficient ?? '1'),
    date: assessment?.date ?? '',
    academicPeriodId: assessment?.academicPeriodId ?? '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const component =
    (levelComponents.some((c) => c.key === form.component) ? form.component : '') ||
    levelComponents[0]?.key ||
    '';
  const scaleId = form.gradeScaleId || scales.find((s) => s.label === '/20')?.id || '';

  async function submit() {
    setBusy(true);
    setError(null);
    const body = {
      title: form.title,
      type: form.type,
      component,
      gradeScaleId: scaleId,
      coefficient: form.coefficient,
      date: form.date || null,
      academicPeriodId: form.academicPeriodId || null,
      ...(assessment
        ? {}
        : {
            classId,
            ...(target.startsWith('u:')
              ? { teachingUnitId: target.slice(2) }
              : { subjectId: target.slice(2) || undefined }),
          }),
    };
    const result = await apiFetch<AssessmentDto>(
      assessment ? `/assessments/${assessment.id}` : '/assessments',
      { method: assessment ? 'PATCH' : 'POST', body },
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
      title={assessment ? 'Modifier l’évaluation' : 'Nouvelle évaluation'}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {!assessment && (
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Classe *"
              value={classChoice}
              onChange={(e) => {
                setClassChoice(e.target.value);
                setTarget('');
              }}
              error={fieldError(error, 'classId')}
            >
              <option value="">Choisir…</option>
              {classes.map((c) => (
                <option key={c.classId} value={c.classId}>
                  {c.label}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Porte sur *"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              disabled={!classId}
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
                <optgroup label="Examen d’UE (responsable de l’UE)">
                  {(components?.units ?? []).map((u) => (
                    <option key={u.id} value={`u:${u.id}`}>
                      UE {u.code} — {u.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </SelectField>
          </div>
        )}
        {!assessment && classes.length === 0 && (
          <Alert tone="info">
            Aucune affectation en cours : une évaluation porte sur une matière affectée à un
            enseignant (Enseignants → Affectations).
          </Alert>
        )}
        <Field
          label="Intitulé *"
          value={form.title}
          onChange={(e) => set({ title: e.target.value })}
          error={fieldError(error, 'title')}
          placeholder="Devoir 1, Interrogation écrite…"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Type *"
            value={form.type}
            onChange={(e) => set({ type: e.target.value as typeof form.type })}
          >
            {ASSESSMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {ASSESSMENT_TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Composante (règle de calcul) *"
            value={component}
            onChange={(e) => set({ component: e.target.value })}
            error={fieldError(error, 'component')}
          >
            {levelComponents.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label} ({c.weight})
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Barème *"
            value={scaleId}
            onChange={(e) => set({ gradeScaleId: e.target.value })}
            error={fieldError(error, 'gradeScaleId')}
            disabled={!!assessment && assessment.graded > 0}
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
            label="Date"
            type="date"
            value={form.date}
            onChange={(e) => set({ date: e.target.value })}
            error={fieldError(error, 'date')}
          />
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
        </div>
        {classId && components && !components.ruleName && (
          <Alert tone="warning">
            Aucune règle de calcul ne s’applique à cette formation : la direction doit la créer
            (Académique → Règles de calcul) avant les évaluations.
          </Alert>
        )}
        {components?.ruleName && (
          <p className="text-xs text-muted">
            Règle appliquée : {components.ruleName} (version {components.ruleVersion}). Les poids
            des composantes et le calcul des moyennes viennent de cette règle.
          </p>
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            {assessment ? 'Enregistrer' : 'Créer'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
