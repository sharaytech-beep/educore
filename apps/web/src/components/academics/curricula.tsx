'use client';

import {
  COURSE_TYPE_LABELS,
  type CurriculumDetail,
  type CurriculumSubjectDto,
  type CurriculumSummary,
  type PaginatedResult,
  type ProgramDetail,
  type SubjectDto,
  type TeachingUnitDto,
} from '@educore/validation';
import { AlertTriangle, Copy, LayoutList, Lock, Pencil, Plus, Trash2, Type } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EntityForm } from '@/components/institution/campuses';
import { IconAction } from '@/components/institution/row-actions';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { useListQuery } from '@/components/institution/list-toolbar';
import { CurriculumLabelsDialog } from './curriculum-labels';
import { frNumber, programOptions, useAcademicTree, useYearOptions } from './shared';

const decimal = (v: string | number) => Number(String(v).replace(',', '.'));

// ─── Liste ─────────────────────────────────────────────────────────────────────

/** Maquettes : une par formation (et spécialité) et par année académique. */
export function CurriculaList() {
  const canManage = useCan('academics.curriculum.manage');
  const router = useRouter();
  const { years, selected, loaded } = useYearOptions();
  const tree = useAcademicTree();
  const programs = programOptions(tree.data);
  const [yearId, setYearId] = useState('');
  const [programId, setProgramId] = useState('');
  useEffect(() => {
    if (!yearId && selected) setYearId(selected.id);
  }, [selected, yearId]);
  const list = useListQuery({ academicYearId: yearId, programId });
  const { data, error, loading, reload } = useApi<PaginatedResult<CurriculumSummary>>(
    loaded ? `/curricula?${list.query}` : null,
  );
  const [creating, setCreating] = useState(false);

  return (
    <Card
      title="Maquettes pédagogiques"
      description="Chaque maquette fixe, pour une année, les UE et matières d’une formation avec leurs coefficients, crédits et volumes horaires."
      actions={
        canManage && (
          <Button
            icon={<Plus className="size-4" />}
            onClick={() => setCreating(true)}
            disabled={programs.length === 0}
          >
            Nouvelle maquette
          </Button>
        )
      }
      className="space-y-4"
    >
      <div className="filter-row flex flex-wrap items-end gap-3">
        <div className="w-44">
          <SelectField
            label="Année"
            value={yearId}
            onChange={(e) => {
              setYearId(e.target.value);
              list.setPage(1);
            }}
          >
            <option value="">Toutes</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="w-64">
          <SelectField
            label="Formation"
            value={programId}
            onChange={(e) => {
              setProgramId(e.target.value);
              list.setPage(1);
            }}
          >
            <option value="">Toutes</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
        </div>
      </div>

      {(loading || !loaded) && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState title="Aucune maquette" icon={<LayoutList className="size-5" />}>
          Créez la maquette d’une formation pour cette année, ou dupliquez celle d’une année
          précédente.
        </EmptyState>
      ) : (
        <>
          <Table>
            <THead>
              <Tr>
                <Th>Formation</Th>
                <Th>Spécialité</Th>
                <Th>Année</Th>
                <Th align="right">UE</Th>
                <Th align="right">Matières</Th>
                <Th align="right">Crédits</Th>
                <Th />
              </Tr>
            </THead>
            <tbody>
              {data.data.map((c) => (
                <Tr key={c.id}>
                  <Td>
                    <Link
                      href={`/academique/maquettes/${c.id}`}
                      className="font-medium text-navy hover:text-primary"
                    >
                      {c.programName}
                    </Link>
                  </Td>
                  <Td>{c.specializationName ?? 'Tronc commun'}</Td>
                  <Td>
                    {c.academicYearName} {c.readOnly && <Badge>Clôturée</Badge>}
                  </Td>
                  <Td align="right">{c.unitCount}</Td>
                  <Td align="right">{c.subjectCount}</Td>
                  <Td align="right">{c.totalCredits}</Td>
                  <Td align="right">
                    <Link
                      href={`/academique/maquettes/${c.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Ouvrir
                    </Link>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={data.meta} onPage={list.setPage} unit="maquette(s)" />
        </>
      )}

      <Dialog open={creating} onClose={() => setCreating(false)} title="Nouvelle maquette">
        {creating && (
          <NewCurriculumForm
            programs={programs}
            years={years.filter((y) => y.status !== 'closed')}
            defaultYearId={yearId}
            defaultProgramId={programId}
            onCancel={() => setCreating(false)}
            onSaved={(id) => router.push(`/academique/maquettes/${id}`)}
          />
        )}
      </Dialog>
    </Card>
  );
}

function NewCurriculumForm({
  programs,
  years,
  defaultYearId,
  defaultProgramId,
  onCancel,
  onSaved,
}: {
  programs: ReturnType<typeof programOptions>;
  years: { id: string; name: string }[];
  defaultYearId: string;
  defaultProgramId: string;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const [programId, setProgramId] = useState(defaultProgramId || programs[0]?.id || '');
  const program = useApi<ProgramDetail>(programId ? `/programs/${programId}` : null);
  const specializations = (program.data?.specializations ?? []).filter((s) => !s.archivedAt);
  const initialYear = years.some((y) => y.id === defaultYearId)
    ? defaultYearId
    : (years[0]?.id ?? '');

  return (
    <EntityForm
      initial={{ academicYearId: initialYear, specializationId: '', notes: '' }}
      path="/curricula"
      method="POST"
      transform={(f) => ({
        programId,
        academicYearId: f.academicYearId,
        specializationId: f.specializationId || null,
        notes: f.notes,
      })}
      onCancel={onCancel}
      onSaved={(data) => onSaved((data as CurriculumDetail).id)}
      render={(form, set, error) => (
        <div className="space-y-4">
          <SelectField
            label="Formation *"
            value={programId}
            onChange={(e) => setProgramId(e.target.value)}
            error={fieldError(error, 'programId')}
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Année académique *"
            value={form.academicYearId}
            onChange={(e) => set('academicYearId', e.target.value)}
            error={fieldError(error, 'academicYearId')}
            hint={years.length === 0 ? 'Aucune année ouverte.' : undefined}
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Spécialité"
            value={form.specializationId}
            onChange={(e) => set('specializationId', e.target.value)}
            error={fieldError(error, 'specializationId')}
          >
            <option value="">Tronc commun (toute la formation)</option>
            {specializations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <Field
            label="Notes"
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
            error={fieldError(error, 'notes')}
          />
        </div>
      )}
    />
  );
}

// ─── Éditeur ───────────────────────────────────────────────────────────────────

type UnitTarget = { levelId: string; periodIndex: number; unit: TeachingUnitDto | null };
type SubjectTarget = { unit: TeachingUnitDto; line: CurriculumSubjectDto | null };
type Deleting =
  { kind: 'unit'; item: TeachingUnitDto } | { kind: 'subject'; item: CurriculumSubjectDto };

/** Maquette d'une formation : niveaux → périodes → UE → matières. */
export function CurriculumEditor({ id }: { id: string }) {
  const canEdit = useCan('academics.curriculum.manage');
  const toast = useToast();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<CurriculumDetail>(`/curricula/${id}`);
  const { years } = useYearOptions();
  const [unitTarget, setUnitTarget] = useState<UnitTarget | null>(null);
  const [subjectTarget, setSubjectTarget] = useState<SubjectTarget | null>(null);
  const [deleting, setDeleting] = useState<Deleting | null>(null);
  const [deleteError, setDeleteError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  const editable = canEdit && !data.readOnly;
  const title = data.specializationName
    ? `${data.programName} — ${data.specializationName}`
    : data.programName;

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    const path =
      deleting.kind === 'unit'
        ? `/teaching-units/${deleting.item.id}`
        : `/curriculum-subjects/${deleting.item.id}`;
    const result = await apiFetch(path, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) {
      setDeleteError(result.error);
      return;
    }
    toast.success(
      deleting.kind === 'unit'
        ? 'Unité d’enseignement supprimée.'
        : 'Matière retirée de la maquette.',
    );
    setDeleting(null);
    reload();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Maquette ${title}`}
        description={`Année ${data.academicYearName} · ${data.unitCount} UE · ${data.subjectCount} matières · ${data.totalCredits} crédits`}
        breadcrumbs={[
          { label: 'Pédagogie' },
          { label: 'Structure académique', href: '/academique' },
          { label: 'Maquettes', href: '/academique/maquettes' },
          { label: `${data.programName} ${data.academicYearName}` },
        ]}
        actions={
          canEdit && (
            <>
              {!data.readOnly && (
                <Button
                  variant="secondary"
                  icon={<Pencil className="size-4" />}
                  onClick={() => setEditingNotes(true)}
                >
                  Notes
                </Button>
              )}
              <Button
                variant="secondary"
                icon={<Type className="size-4" />}
                onClick={() => setLabelsOpen(true)}
              >
                Intitulés
              </Button>
              <Button
                variant="secondary"
                icon={<Copy className="size-4" />}
                onClick={() => setDuplicating(true)}
              >
                Dupliquer vers une autre année
              </Button>
            </>
          )
        }
      />
      {canEdit && (
        <CurriculumLabelsDialog
          open={labelsOpen}
          onClose={() => setLabelsOpen(false)}
          programId={data.programId}
          programName={data.programName}
          onSaved={reload}
        />
      )}

      {data.readOnly && (
        <Alert tone="info">
          <span className="inline-flex items-center gap-2">
            <Lock className="size-4" /> L’année {data.academicYearName} est clôturée : cette
            maquette est en lecture seule.
          </span>
        </Alert>
      )}
      {data.notes && <p className="text-sm text-muted">{data.notes}</p>}

      {data.levels.length === 0 && (
        <EmptyState title="Aucun niveau" icon={<LayoutList className="size-5" />}>
          Ajoutez d’abord les niveaux de la formation (onglet « Diplômes et formations »).
        </EmptyState>
      )}

      {data.levels.map((level) => (
        <Card key={level.id} title={level.name} description={`${level.credits} crédits`}>
          <div className="space-y-6">
            {level.periods.map((period) => (
              <section key={period.index} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                  <h3 className="text-sm font-semibold text-navy">
                    {period.label}
                    <span className="ml-2 font-normal text-muted">
                      {period.credits} crédits · {period.hours} h
                    </span>
                  </h3>
                  {editable && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Plus className="size-4" />}
                      onClick={() =>
                        setUnitTarget({ levelId: level.id, periodIndex: period.index, unit: null })
                      }
                    >
                      Ajouter une UE
                    </Button>
                  )}
                </div>
                {period.units.length === 0 ? (
                  <p className="text-sm text-muted">Aucune unité d’enseignement.</p>
                ) : (
                  period.units.map((unit) => (
                    <UnitBlock
                      key={unit.id}
                      unit={unit}
                      system={data.system}
                      editable={editable}
                      onEdit={() =>
                        setUnitTarget({ levelId: level.id, periodIndex: period.index, unit })
                      }
                      onDelete={() => setDeleting({ kind: 'unit', item: unit })}
                      onAddSubject={() => setSubjectTarget({ unit, line: null })}
                      onEditSubject={(line) => setSubjectTarget({ unit, line })}
                      onDeleteSubject={(line) => setDeleting({ kind: 'subject', item: line })}
                    />
                  ))
                )}
              </section>
            ))}
          </div>
        </Card>
      ))}

      <Dialog
        open={unitTarget !== null}
        onClose={() => setUnitTarget(null)}
        title={
          unitTarget?.unit ? 'Modifier l’unité d’enseignement' : 'Nouvelle unité d’enseignement'
        }
        wide
      >
        {unitTarget && (
          <EntityForm
            initial={
              unitTarget.unit
                ? {
                    code: unitTarget.unit.code,
                    name: unitTarget.unit.name,
                    credits: unitTarget.unit.credits as string | number,
                    coefficient: unitTarget.unit.coefficient as string | number,
                    isOptional: unitTarget.unit.isOptional,
                  }
                : {
                    code: '',
                    name: '',
                    credits: '' as string | number,
                    coefficient: 1 as string | number,
                    isOptional: false,
                  }
            }
            path={
              unitTarget.unit ? `/teaching-units/${unitTarget.unit.id}` : `/curricula/${id}/units`
            }
            method={unitTarget.unit ? 'PATCH' : 'POST'}
            transform={(f) => ({
              levelId: unitTarget.levelId,
              periodIndex: unitTarget.periodIndex,
              code: f.code,
              name: f.name,
              credits: f.credits === '' ? 0 : Number(f.credits),
              coefficient: f.coefficient === '' ? 1 : decimal(f.coefficient),
              isOptional: f.isOptional,
            })}
            onCancel={() => setUnitTarget(null)}
            onSaved={() => {
              setUnitTarget(null);
              reload();
            }}
            render={(form, set, err) => (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Code *"
                  value={form.code}
                  onChange={(e) => set('code', e.target.value)}
                  error={fieldError(err, 'code')}
                  hint="Ex. UE11"
                />
                <Field
                  label="Intitulé *"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={fieldError(err, 'name')}
                />
                <Field
                  label="Crédits"
                  type="number"
                  min={0}
                  value={String(form.credits)}
                  onChange={(e) => set('credits', e.target.value)}
                  error={fieldError(err, 'credits')}
                />
                <Field
                  label="Coefficient"
                  inputMode="decimal"
                  value={String(form.coefficient)}
                  onChange={(e) => set('coefficient', e.target.value)}
                  error={fieldError(err, 'coefficient')}
                />
                <CheckboxField
                  label="UE optionnelle"
                  checked={form.isOptional}
                  onChange={(v) => set('isOptional', v)}
                />
              </div>
            )}
          />
        )}
      </Dialog>

      <Dialog
        open={subjectTarget !== null}
        onClose={() => setSubjectTarget(null)}
        title={
          subjectTarget?.line
            ? 'Modifier la matière'
            : `Ajouter une matière à ${subjectTarget?.unit.code ?? ''}`
        }
        wide
      >
        {subjectTarget && (
          <SubjectLineForm
            target={subjectTarget}
            onDone={(saved) => {
              setSubjectTarget(null);
              if (saved) reload();
            }}
          />
        )}
      </Dialog>

      <Dialog
        open={duplicating}
        onClose={() => setDuplicating(false)}
        title="Dupliquer la maquette"
      >
        {duplicating && (
          <EntityForm
            initial={{
              academicYearId:
                years.find((y) => y.id !== data.academicYearId && y.status !== 'closed')?.id ?? '',
            }}
            path={`/curricula/${id}/duplicate`}
            method="POST"
            onCancel={() => setDuplicating(false)}
            onSaved={(created) => {
              setDuplicating(false);
              router.push(`/academique/maquettes/${(created as CurriculumDetail).id}`);
            }}
            render={(form, set, err) => (
              <div className="space-y-3">
                <p className="text-sm text-muted">
                  Les UE et matières sont copiées vers l’année choisie ; la maquette d’origine n’est
                  pas modifiée.
                </p>
                <SelectField
                  label="Année de destination *"
                  value={form.academicYearId}
                  onChange={(e) => set('academicYearId', e.target.value)}
                  error={fieldError(err, 'academicYearId')}
                >
                  {years
                    .filter((y) => y.id !== data.academicYearId && y.status !== 'closed')
                    .map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                </SelectField>
              </div>
            )}
          />
        )}
      </Dialog>

      <Dialog
        open={editingNotes}
        onClose={() => setEditingNotes(false)}
        title="Notes de la maquette"
      >
        {editingNotes && (
          <EntityForm
            initial={{ notes: data.notes ?? '' }}
            path={`/curricula/${id}`}
            method="PATCH"
            onCancel={() => setEditingNotes(false)}
            onSaved={() => {
              setEditingNotes(false);
              reload();
            }}
            render={(form, set, err) => (
              <Field
                label="Notes"
                value={form.notes}
                onChange={(e) => set('notes', e.target.value)}
                error={fieldError(err, 'notes')}
              />
            )}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        title={
          deleting?.kind === 'unit'
            ? `Supprimer l’UE « ${deleting.item.name} »`
            : `Retirer « ${deleting?.item.name ?? ''} »`
        }
        message={
          deleting?.kind === 'unit'
            ? 'L’UE et ses matières sont retirées de la maquette. Une UE déjà utilisée pour des notes ne peut pas être supprimée.'
            : 'La matière est retirée de cette UE ; elle reste dans le catalogue.'
        }
        confirmLabel={deleting?.kind === 'unit' ? 'Supprimer' : 'Retirer'}
        danger
        loading={busy}
        error={deleteError && <Alert tone="error">{deleteError.message}</Alert>}
        onConfirm={() => void remove()}
        onClose={() => {
          setDeleting(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}

function UnitBlock({
  unit,
  system,
  editable,
  onEdit,
  onDelete,
  onAddSubject,
  onEditSubject,
  onDeleteSubject,
}: {
  unit: TeachingUnitDto;
  system: CurriculumDetail['system'];
  editable: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onAddSubject: () => void;
  onEditSubject: (line: CurriculumSubjectDto) => void;
  onDeleteSubject: (line: CurriculumSubjectDto) => void;
}) {
  const creditGap =
    system === 'lmd' && unit.subjects.length > 0 && unit.subjectCredits !== unit.credits;
  return (
    <div className="rounded-lg border border-line">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-navy">{unit.code}</span>
          <span className="text-navy">{unit.name}</span>
          <Badge tone="info">{unit.credits} crédits</Badge>
          <Badge>coef. {frNumber(unit.coefficient)}</Badge>
          {unit.isOptional && <Badge tone="warning">Optionnelle</Badge>}
          {creditGap && (
            <span
              className="inline-flex items-center gap-1 text-xs text-warning"
              title="Les crédits des matières ne correspondent pas à ceux de l’UE."
            >
              <AlertTriangle className="size-3.5" /> Matières : {unit.subjectCredits} crédits
            </span>
          )}
        </div>
        {editable && (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              icon={<Plus className="size-4" />}
              onClick={onAddSubject}
            >
              Matière
            </Button>
            <IconAction label={`Modifier ${unit.code}`} onClick={onEdit}>
              <Pencil className="size-4" />
            </IconAction>
            <IconAction label={`Supprimer ${unit.code}`} onClick={onDelete} danger>
              <Trash2 className="size-4" />
            </IconAction>
          </div>
        )}
      </div>
      {unit.subjects.length === 0 ? (
        <p className="px-3 py-3 text-sm text-muted">Aucune matière dans cette UE.</p>
      ) : (
        <Table className="rounded-none border-0">
          <THead>
            <Tr>
              <Th>Code</Th>
              <Th>Matière</Th>
              <Th align="right">Coef.</Th>
              <Th align="right">Crédits</Th>
              <Th align="right">CM</Th>
              <Th align="right">TD</Th>
              <Th align="right">TP</Th>
              <Th align="right">Autres</Th>
              <Th align="right">Total</Th>
              {editable && <Th />}
            </Tr>
          </THead>
          <tbody>
            {unit.subjects.map((s) => (
              <Tr key={s.id}>
                <Td>{s.code}</Td>
                <Td>
                  {s.name} {s.isOptional && <Badge tone="warning">Optionnelle</Badge>}
                  <div className="text-xs text-muted">
                    {s.courseTypes.map((t) => COURSE_TYPE_LABELS[t]).join(' · ')}
                  </div>
                </Td>
                <Td align="right">{frNumber(s.coefficient)}</Td>
                <Td align="right">{s.credits}</Td>
                <Td align="right">{s.lectureHours}</Td>
                <Td align="right">{s.tutorialHours}</Td>
                <Td align="right">{s.practicalHours}</Td>
                <Td align="right">{s.otherHours}</Td>
                <Td align="right">
                  <span className="font-medium text-navy">{s.totalHours} h</span>
                </Td>
                {editable && (
                  <Td>
                    <div className="flex justify-end gap-1">
                      <IconAction label={`Modifier ${s.name}`} onClick={() => onEditSubject(s)}>
                        <Pencil className="size-4" />
                      </IconAction>
                      <IconAction
                        label={`Retirer ${s.name}`}
                        onClick={() => onDeleteSubject(s)}
                        danger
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
    </div>
  );
}

/** Ajout (choix dans le catalogue) ou modification d'une matière de la maquette. */
function SubjectLineForm({
  target,
  onDone,
}: {
  target: SubjectTarget;
  onDone: (saved: boolean) => void;
}) {
  const { unit, line } = target;
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const catalog = useApi<PaginatedResult<SubjectDto>>(
    line ? null : `/subjects?pageSize=50&sort=name${q ? `&q=${encodeURIComponent(q)}` : ''}`,
  );
  const already = new Set(unit.subjects.map((s) => s.subjectId));
  const choices = (catalog.data?.data ?? []).filter((s) => !already.has(s.id));
  const [subjectId, setSubjectId] = useState('');
  const chosen = choices.find((s) => s.id === subjectId) ?? null;
  const pickedId = subjectId || choices[0]?.id || '';

  return (
    <EntityForm
      key={line ? line.id : 'new'}
      initial={{
        coefficient: (line?.coefficient ?? '') as string | number,
        credits: (line?.credits ?? '') as string | number,
        lectureHours: (line?.lectureHours ?? 0) as string | number,
        tutorialHours: (line?.tutorialHours ?? 0) as string | number,
        practicalHours: (line?.practicalHours ?? 0) as string | number,
        otherHours: (line?.otherHours ?? 0) as string | number,
        isOptional: line?.isOptional ?? false,
      }}
      path={line ? `/curriculum-subjects/${line.id}` : `/teaching-units/${unit.id}/subjects`}
      method={line ? 'PATCH' : 'POST'}
      transform={(f) => ({
        ...(line ? {} : { subjectId: pickedId }),
        ...(f.coefficient === '' ? {} : { coefficient: decimal(f.coefficient) }),
        ...(f.credits === '' ? {} : { credits: Number(f.credits) }),
        lectureHours: Number(f.lectureHours || 0),
        tutorialHours: Number(f.tutorialHours || 0),
        practicalHours: Number(f.practicalHours || 0),
        otherHours: Number(f.otherHours || 0),
        isOptional: f.isOptional,
      })}
      onCancel={() => onDone(false)}
      onSaved={() => onDone(true)}
      render={(form, set, err) => (
        <div className="space-y-4">
          {line ? (
            <p className="text-sm text-navy">
              <span className="font-semibold">{line.code}</span> {line.name}
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Rechercher dans le catalogue"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Code ou intitulé…"
              />
              <SelectField
                label="Matière *"
                value={pickedId}
                onChange={(e) => setSubjectId(e.target.value)}
                error={fieldError(err, 'subjectId')}
                hint={
                  catalog.data && choices.length === 0
                    ? 'Aucune matière disponible : ajoutez-la d’abord au catalogue.'
                    : undefined
                }
              >
                {choices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectField>
            </div>
          )}
          <p className="text-xs text-muted">
            {line
              ? 'Ces valeurs sont propres à cette maquette.'
              : `Coefficient et crédits laissés vides : repris du catalogue${chosen ? ` (coef. ${frNumber(chosen.defaultCoefficient)}, ${chosen.defaultCredits ?? 0} crédits)` : ''}.`}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Coefficient"
              inputMode="decimal"
              value={String(form.coefficient)}
              onChange={(e) => set('coefficient', e.target.value)}
              error={fieldError(err, 'coefficient')}
            />
            <Field
              label="Crédits"
              type="number"
              min={0}
              value={String(form.credits)}
              onChange={(e) => set('credits', e.target.value)}
              error={fieldError(err, 'credits')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field
              label="CM (h)"
              type="number"
              min={0}
              value={String(form.lectureHours)}
              onChange={(e) => set('lectureHours', e.target.value)}
              error={fieldError(err, 'lectureHours')}
            />
            <Field
              label="TD (h)"
              type="number"
              min={0}
              value={String(form.tutorialHours)}
              onChange={(e) => set('tutorialHours', e.target.value)}
              error={fieldError(err, 'tutorialHours')}
            />
            <Field
              label="TP (h)"
              type="number"
              min={0}
              value={String(form.practicalHours)}
              onChange={(e) => set('practicalHours', e.target.value)}
              error={fieldError(err, 'practicalHours')}
            />
            <Field
              label="Autres (h)"
              type="number"
              min={0}
              value={String(form.otherHours)}
              onChange={(e) => set('otherHours', e.target.value)}
              error={fieldError(err, 'otherHours')}
            />
          </div>
          <CheckboxField
            label="Matière optionnelle"
            checked={form.isOptional}
            onChange={(v) => set('isOptional', v)}
          />
        </div>
      )}
    />
  );
}
