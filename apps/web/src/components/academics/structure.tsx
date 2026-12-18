'use client';

import {
  DEGREE_SYSTEMS,
  DEGREE_SYSTEM_LABELS,
  PERIOD_KINDS,
  PERIOD_KIND_LABELS,
  PROGRAM_TYPES,
  PROGRAM_TYPE_LABELS,
  type AcademicTreeDegree,
  type DegreeDto,
  type DepartmentDto,
  type LevelDto,
  type PaginatedResult,
  type ProgramDetail,
  type SpecializationDto,
} from '@educore/validation';
import { ChevronRight, GraduationCap, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { EntityForm, nullsToEmpty } from '@/components/institution/campuses';
import { IconAction, RowActions } from '@/components/institution/row-actions';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { TextArea } from '@/components/admissions/shared';
import { useAcademicTree } from './shared';

type Selection = { kind: 'degree' | 'program'; id: string } | null;

/** Diplôme → Formation → Niveaux : arborescence navigable et fiche de l'élément choisi. */
export function AcademicStructure() {
  const canManage = useCan('academics.structure.manage');
  const tree = useAcademicTree();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [selection, setSelection] = useState<Selection>(() => {
    const program = params.get('formation');
    return program ? { kind: 'program', id: program } : null;
  });
  const [creating, setCreating] = useState<'degree' | 'program' | null>(null);

  function select(next: Selection) {
    setSelection(next);
    router.replace(next?.kind === 'program' ? `${pathname}?formation=${next.id}` : pathname, {
      scroll: false,
    });
  }

  const degrees = tree.data ?? [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(260px,340px)_1fr]">
      <Card
        title="Arborescence"
        description="Diplômes, formations et niveaux."
        actions={
          canManage && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                icon={<Plus className="size-4" />}
                onClick={() => setCreating('degree')}
              >
                Diplôme
              </Button>
              <Button
                size="sm"
                icon={<Plus className="size-4" />}
                onClick={() => setCreating('program')}
                disabled={degrees.length === 0}
                title={degrees.length === 0 ? 'Créez d’abord un diplôme' : undefined}
              >
                Formation
              </Button>
            </div>
          )
        }
      >
        {tree.loading && !tree.data ? (
          <Loading />
        ) : tree.error ? (
          <LoadError message={tree.error.message} onRetry={tree.reload} />
        ) : degrees.length === 0 ? (
          <EmptyState title="Aucun diplôme" icon={<GraduationCap className="size-5" />}>
            Commencez par créer un diplôme (Licence, BTS, Master…), puis ses formations.
          </EmptyState>
        ) : (
          <TreeView degrees={degrees} selection={selection} onSelect={select} />
        )}
      </Card>

      <div className="min-w-0">
        {selection?.kind === 'program' ? (
          <ProgramPanel
            key={selection.id}
            id={selection.id}
            degrees={degrees}
            onChanged={tree.reload}
          />
        ) : selection?.kind === 'degree' ? (
          <DegreePanel
            key={selection.id}
            id={selection.id}
            onChanged={tree.reload}
            onArchived={() => {
              select(null);
              tree.reload();
            }}
          />
        ) : (
          <Card>
            <EmptyState title="Choisissez un élément" icon={<Layers className="size-5" />}>
              Sélectionnez un diplôme ou une formation dans l’arborescence pour voir et gérer ses
              niveaux et spécialités. Le programme des cours (maquette) s’ouvre depuis la carte de
              chaque filière, dans Filières et classes.
            </EmptyState>
          </Card>
        )}
      </div>

      <Dialog
        open={creating === 'degree'}
        onClose={() => setCreating(null)}
        title="Nouveau diplôme"
        wide
      >
        {creating === 'degree' && (
          <DegreeForm
            onCancel={() => setCreating(null)}
            onSaved={(d) => {
              setCreating(null);
              tree.reload();
              select({ kind: 'degree', id: d.id });
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={creating === 'program'}
        onClose={() => setCreating(null)}
        title="Nouvelle formation"
        wide
      >
        {creating === 'program' && (
          <ProgramForm
            degrees={degrees}
            onCancel={() => setCreating(null)}
            onSaved={(p) => {
              setCreating(null);
              tree.reload();
              select({ kind: 'program', id: p.id });
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function TreeView({
  degrees,
  selection,
  onSelect,
}: {
  degrees: AcademicTreeDegree[];
  selection: Selection;
  onSelect: (s: Selection) => void;
}) {
  return (
    <ul className="space-y-1" role="tree" aria-label="Diplômes et formations">
      {degrees.map((d) => (
        <li key={d.id} role="treeitem" aria-expanded>
          <button
            type="button"
            onClick={() => onSelect({ kind: 'degree', id: d.id })}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-navy hover:bg-surface',
              selection?.kind === 'degree' &&
                selection.id === d.id &&
                'bg-primary-light text-primary',
            )}
          >
            <GraduationCap className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{d.name}</span>
            <span className="ml-auto text-xs font-normal text-muted">{d.code}</span>
          </button>
          {d.programs.length > 0 && (
            <ul className="ml-4 border-l border-line pl-2" role="group">
              {d.programs.map((p) => (
                <li key={p.id} role="treeitem">
                  <button
                    type="button"
                    onClick={() => onSelect({ kind: 'program', id: p.id })}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-navy hover:bg-surface',
                      selection?.kind === 'program' &&
                        selection.id === p.id &&
                        'bg-primary-light font-medium text-primary',
                    )}
                  >
                    <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden />
                    <span className="truncate">{p.name}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">
                      {p.levels.map((l) => l.code).join(' · ') || 'aucun niveau'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

// ─── Diplôme ───

const emptyDegree = {
  code: '',
  name: '',
  cycle: '',
  system: 'lmd',
  periodKind: 'semester',
  periodsPerLevel: 2 as string | number,
  description: '',
};

function DegreeForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial?: DegreeDto;
  onSaved: (d: DegreeDto) => void;
  onCancel: () => void;
}) {
  return (
    <EntityForm
      initial={initial ? { ...emptyDegree, ...nullsToEmpty(initial) } : emptyDegree}
      path={initial ? `/degrees/${initial.id}` : '/degrees'}
      method={initial ? 'PATCH' : 'POST'}
      transform={(f) => ({
        code: f.code,
        name: f.name,
        cycle: f.cycle,
        system: f.system,
        periodKind: f.periodKind,
        periodsPerLevel: Number(f.periodsPerLevel),
        description: f.description,
      })}
      onCancel={onCancel}
      onSaved={(d) => onSaved(d as DegreeDto)}
      render={(form, set, error) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Code *"
            value={form.code}
            onChange={(e) => set('code', e.target.value)}
            error={fieldError(error, 'code')}
            hint="Ex. LIC, BTS, MAST"
          />
          <Field
            label="Intitulé *"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            error={fieldError(error, 'name')}
          />
          <Field
            label="Cycle"
            value={form.cycle}
            onChange={(e) => set('cycle', e.target.value)}
            error={fieldError(error, 'cycle')}
            hint="Ex. Licence, Master"
          />
          <SelectField
            label="Système pédagogique *"
            value={form.system}
            onChange={(e) => set('system', e.target.value)}
            error={fieldError(error, 'system')}
          >
            {DEGREE_SYSTEMS.map((s) => (
              <option key={s} value={s}>
                {DEGREE_SYSTEM_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Découpage de chaque niveau *"
            value={form.periodKind}
            onChange={(e) => set('periodKind', e.target.value)}
            error={fieldError(error, 'periodKind')}
          >
            {PERIOD_KINDS.map((k) => (
              <option key={k} value={k}>
                En {PERIOD_KIND_LABELS[k].many}
              </option>
            ))}
          </SelectField>
          <Field
            label="Périodes par niveau *"
            type="number"
            min={1}
            max={12}
            value={String(form.periodsPerLevel)}
            onChange={(e) => set('periodsPerLevel', e.target.value)}
            error={fieldError(error, 'periodsPerLevel')}
            hint="2 semestres, 3 trimestres, 1 année…"
          />
          <div className="sm:col-span-2">
            <Field
              label="Description"
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              error={fieldError(error, 'description')}
            />
          </div>
        </div>
      )}
    />
  );
}

function DegreePanel({
  id,
  onChanged,
  onArchived,
}: {
  id: string;
  onChanged: () => void;
  onArchived: () => void;
}) {
  const canManage = useCan('academics.structure.manage');
  const { data, error, loading, reload } = useApi<DegreeDto>(`/degrees/${id}`);
  const [editing, setEditing] = useState(false);

  if (loading && !data)
    return (
      <Card>
        <Loading />
      </Card>
    );
  if (error || !data)
    return (
      <Card>
        <LoadError message={error?.message ?? 'Diplôme introuvable.'} onRetry={reload} />
      </Card>
    );

  return (
    <Card
      title={data.name}
      description={`${DEGREE_SYSTEM_LABELS[data.system]} · ${data.periodsPerLevel} ${
        data.periodsPerLevel > 1
          ? PERIOD_KIND_LABELS[data.periodKind].many
          : PERIOD_KIND_LABELS[data.periodKind].one.toLowerCase()
      } par niveau`}
      actions={
        canManage && (
          <>
            <RowActions
              basePath="/degrees"
              id={data.id}
              label={data.name}
              archived={data.archivedAt !== null}
              onEdit={() => setEditing(true)}
              onDone={onArchived}
              canDelete={false}
            />
          </>
        )
      }
    >
      <dl className="grid gap-4 text-sm sm:grid-cols-3">
        <Info label="Code" value={data.code} />
        <Info label="Cycle" value={data.cycle ?? '—'} />
        <Info label="Formations" value={String(data.programCount)} />
      </dl>
      {data.description && <p className="mt-4 text-sm text-muted">{data.description}</p>}
      <Dialog open={editing} onClose={() => setEditing(false)} title="Modifier le diplôme" wide>
        {editing && (
          <DegreeForm
            initial={data}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              reload();
              onChanged();
            }}
          />
        )}
      </Dialog>
    </Card>
  );
}

// ─── Formation ───

const emptyProgram = {
  degreeId: '',
  departmentId: '',
  code: '',
  name: '',
  type: 'university',
  description: '',
  accreditation: '',
};

function useDepartments() {
  const { data } = useApi<PaginatedResult<DepartmentDto>>('/departments?pageSize=100&sort=name');
  return data?.data ?? [];
}

function ProgramForm({
  degrees,
  initial,
  onSaved,
  onCancel,
}: {
  degrees: AcademicTreeDegree[];
  initial?: ProgramDetail;
  onSaved: (p: { id: string }) => void;
  onCancel: () => void;
}) {
  const departments = useDepartments();
  return (
    <EntityForm
      initial={
        initial
          ? {
              ...emptyProgram,
              degreeId: initial.degreeId,
              departmentId: initial.departmentId ?? '',
              code: initial.code,
              name: initial.name,
              type: initial.type,
              description: initial.description ?? '',
              accreditation: initial.accreditation ?? '',
            }
          : { ...emptyProgram, degreeId: degrees[0]?.id ?? '' }
      }
      path={initial ? `/programs/${initial.id}` : '/programs'}
      method={initial ? 'PATCH' : 'POST'}
      transform={(f) => ({ ...f, departmentId: f.departmentId || null })}
      onCancel={onCancel}
      onSaved={(p) => onSaved(p as { id: string })}
      render={(form, set, error) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Diplôme *"
            value={form.degreeId}
            onChange={(e) => set('degreeId', e.target.value)}
            error={fieldError(error, 'degreeId')}
          >
            {degrees.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Type de formation *"
            value={form.type}
            onChange={(e) => set('type', e.target.value)}
            error={fieldError(error, 'type')}
          >
            {PROGRAM_TYPES.map((t) => (
              <option key={t} value={t}>
                {PROGRAM_TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
          <Field
            label="Code *"
            value={form.code}
            onChange={(e) => set('code', e.target.value)}
            error={fieldError(error, 'code')}
          />
          <Field
            label="Intitulé *"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            error={fieldError(error, 'name')}
          />
          <SelectField
            label="Département"
            value={form.departmentId}
            onChange={(e) => set('departmentId', e.target.value)}
            error={fieldError(error, 'departmentId')}
          >
            <option value="">Aucun</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.campusName})
              </option>
            ))}
          </SelectField>
          <Field
            label="Description"
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            error={fieldError(error, 'description')}
          />
          <div className="sm:col-span-2">
            <TextArea
              label="Habilitation et accréditation"
              value={form.accreditation}
              rows={3}
              onChange={(v) => set('accreditation', v)}
              error={fieldError(error, 'accreditation')}
              hint="Reprise telle quelle sur l’attestation de réussite, ex. « Cette formation est dispensée dans le cadre de l’habilitation… accordée par l’arrêté n°… »."
            />
          </div>
        </div>
      )}
    />
  );
}

function ProgramPanel({
  id,
  degrees,
  onChanged,
}: {
  id: string;
  degrees: AcademicTreeDegree[];
  onChanged: () => void;
}) {
  const canManage = useCan('academics.structure.manage');
  const { data, error, loading, reload } = useApi<ProgramDetail>(`/programs/${id}`);
  const [editing, setEditing] = useState(false);
  const refresh = () => {
    reload();
    onChanged();
  };

  if (loading && !data)
    return (
      <Card>
        <Loading />
      </Card>
    );
  if (error || !data)
    return (
      <Card>
        <LoadError message={error?.message ?? 'Formation introuvable.'} onRetry={reload} />
      </Card>
    );

  const kind = PERIOD_KIND_LABELS[data.degree.periodKind];
  return (
    <div className="space-y-6">
      <Card
        title={data.name}
        description={`${data.degreeName} · formation ${PROGRAM_TYPE_LABELS[data.type].toLowerCase()}`}
        actions={
          canManage && (
            <>
              <RowActions
                basePath="/programs"
                id={data.id}
                label={data.name}
                archived={data.archivedAt !== null}
                onEdit={() => setEditing(true)}
                onDone={refresh}
                canDelete={false}
              />
            </>
          )
        }
      >
        <dl className="grid gap-4 text-sm sm:grid-cols-4">
          <Info label="Code" value={data.code} />
          <Info label="Département" value={data.departmentName ?? '—'} />
          <Info label="Système" value={DEGREE_SYSTEM_LABELS[data.degree.system]} />
          <Info
            label="Découpage"
            value={`${data.degree.periodsPerLevel} ${data.degree.periodsPerLevel > 1 ? kind.many : kind.one.toLowerCase()} par niveau`}
          />
        </dl>
        {data.archivedAt && (
          <p className="mt-3">
            <Badge tone="warning">Formation archivée</Badge>
          </p>
        )}
      </Card>
      <LevelsCard program={data} onChanged={refresh} />
      <SpecializationsCard program={data} onChanged={refresh} />
      <Dialog open={editing} onClose={() => setEditing(false)} title="Modifier la formation" wide>
        {editing && (
          <ProgramForm
            degrees={degrees}
            initial={data}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              refresh();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function LevelsCard({ program, onChanged }: { program: ProgramDetail; onChanged: () => void }) {
  const canManage = useCan('academics.structure.manage');
  const toast = useToast();
  const [editing, setEditing] = useState<LevelDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<LevelDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const nextRank = Math.max(0, ...program.levels.map((l) => l.rank)) + 1;

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    setDeleteError(null);
    const result = await apiFetch(`/levels/${deleting.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) {
      setDeleteError(result.error.message);
      return;
    }
    toast.success(`Niveau « ${deleting.name} » supprimé.`);
    setDeleting(null);
    onChanged();
  }

  return (
    <Card
      title="Niveaux"
      description="Années du cursus, dans l’ordre (L1, L2, L3…)."
      actions={
        canManage && (
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Ajouter un niveau
          </Button>
        )
      }
    >
      {program.levels.length === 0 ? (
        <EmptyState title="Aucun niveau">
          Ajoutez les niveaux de la formation pour construire ses maquettes.
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Rang</Th>
              <Th>Code</Th>
              <Th>Intitulé</Th>
              {canManage && <Th />}
            </Tr>
          </THead>
          <tbody>
            {program.levels.map((l) => (
              <Tr key={l.id}>
                <Td>{l.rank}</Td>
                <Td>
                  <span className="font-medium text-navy">{l.code}</span>
                </Td>
                <Td>{l.name}</Td>
                {canManage && (
                  <Td align="right">
                    <div className="flex justify-end gap-1">
                      <IconAction label={`Modifier ${l.name}`} onClick={() => setEditing(l)}>
                        <Pencil className="size-4" />
                      </IconAction>
                      <IconAction
                        label={`Supprimer ${l.name}`}
                        danger
                        onClick={() => setDeleting(l)}
                      >
                        <Trash2 className="size-4" />
                      </IconAction>
                    </div>
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouveau niveau' : 'Modifier le niveau'}
      >
        {editing !== null && (
          <EntityForm
            initial={
              editing === 'new'
                ? { code: `N${nextRank}`, name: '', rank: nextRank as string | number }
                : { code: editing.code, name: editing.name, rank: editing.rank as string | number }
            }
            path={editing === 'new' ? `/programs/${program.id}/levels` : `/levels/${editing.id}`}
            method={editing === 'new' ? 'POST' : 'PATCH'}
            transform={(f) => ({ code: f.code, name: f.name, rank: Number(f.rank) })}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              onChanged();
            }}
            render={(form, set, error) => (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field
                  label="Rang *"
                  type="number"
                  min={1}
                  max={20}
                  value={String(form.rank)}
                  onChange={(e) => set('rank', e.target.value)}
                  error={fieldError(error, 'rank')}
                />
                <Field
                  label="Code *"
                  value={form.code}
                  onChange={(e) => set('code', e.target.value)}
                  error={fieldError(error, 'code')}
                  hint="Ex. L1"
                />
                <Field
                  label="Intitulé *"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={fieldError(error, 'name')}
                  hint="Ex. Licence 1"
                />
              </div>
            )}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        title={`Supprimer « ${deleting?.name ?? ''} »`}
        message="Le niveau ne peut être supprimé que s’il n’est utilisé par aucune maquette ni aucune classe."
        confirmLabel="Supprimer"
        danger
        loading={busy}
        error={deleteError}
        onConfirm={remove}
        onClose={() => {
          setDeleting(null);
          setDeleteError(null);
        }}
      />
    </Card>
  );
}

function SpecializationsCard({
  program,
  onChanged,
}: {
  program: ProgramDetail;
  onChanged: () => void;
}) {
  const canManage = useCan('academics.structure.manage');
  const [editing, setEditing] = useState<SpecializationDto | 'new' | null>(null);
  return (
    <Card
      title="Spécialités"
      description="Options de la formation ; une maquette peut être propre à une spécialité."
      actions={
        canManage && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus className="size-4" />}
            onClick={() => setEditing('new')}
          >
            Ajouter une spécialité
          </Button>
        )
      }
    >
      {program.specializations.length === 0 ? (
        <p className="text-sm text-muted">Aucune spécialité.</p>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Code</Th>
              <Th>Intitulé</Th>
              {canManage && <Th />}
            </Tr>
          </THead>
          <tbody>
            {program.specializations.map((s) => (
              <Tr key={s.id} muted={s.archivedAt !== null}>
                <Td>
                  <span className="font-medium text-navy">{s.code}</span>
                </Td>
                <Td>
                  {s.name} {s.archivedAt && <Badge>Archivée</Badge>}
                </Td>
                {canManage && (
                  <Td>
                    <RowActions
                      basePath="/specializations"
                      id={s.id}
                      label={s.name}
                      archived={s.archivedAt !== null}
                      onEdit={() => setEditing(s)}
                      onDone={onChanged}
                      canDelete={false}
                    />
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouvelle spécialité' : 'Modifier la spécialité'}
      >
        {editing !== null && (
          <EntityForm
            initial={
              editing === 'new'
                ? { code: '', name: '' }
                : { code: editing.code, name: editing.name }
            }
            path={
              editing === 'new'
                ? `/programs/${program.id}/specializations`
                : `/specializations/${editing.id}`
            }
            method={editing === 'new' ? 'POST' : 'PATCH'}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              onChanged();
            }}
            render={(form, set, error) => (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Code *"
                  value={form.code}
                  onChange={(e) => set('code', e.target.value)}
                  error={fieldError(error, 'code')}
                />
                <Field
                  label="Intitulé *"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={fieldError(error, 'name')}
                />
              </div>
            )}
          />
        )}
      </Dialog>
    </Card>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium text-navy">{value}</dd>
    </div>
  );
}
