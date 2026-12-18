'use client';

import {
  missingLevels,
  programBulletins,
  programFormatOf,
  type AcademicTreeDegree,
  type AcademicYearOption,
  type ClassCountsDto,
  type ClassDto,
  type CurriculumSummary,
  type LevelDto,
  type PaginatedResult,
  type ProgramDetail,
  type ProgramDto,
  type SpecializationDto,
} from '@educore/validation';
import {
  FileSpreadsheet,
  FileText,
  GraduationCap,
  LayoutList,
  Pencil,
  Plus,
  Power,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { RowActions } from '@/components/institution/row-actions';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { InlineEdit } from '@/components/ui/inline-edit';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { NewCurriculumForm } from './curricula';
import { ProgramFormatForm, QuickClassForm, QuickProgramForm } from './programs-forms';
import { ProgramsImportDialog } from './programs-import';
import { programOptions, useAcademicTree, useYearOptions } from './shared';

type HubProgram = ProgramDto & { levels: LevelDto[]; degree: AcademicTreeDegree };

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Toutes les classes actives d'une année (l'API rend 100 lignes au plus par page). */
function useYearClasses(yearId: string) {
  const [data, setData] = useState<ClassDto[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!yearId) return;
    let live = true;
    void (async () => {
      const all: ClassDto[] = [];
      for (let page = 1; ; page++) {
        const res = await apiFetch<PaginatedResult<ClassDto>>(
          `/classes?pageSize=100&sort=code&academicYearId=${yearId}&page=${page}`,
        );
        if (!live) return;
        if (!res.ok) return setError(res.error);
        all.push(...res.data.data);
        if (res.data.data.length === 0 || all.length >= res.data.meta.total) break;
      }
      setError(null);
      setData(all);
    })();
    return () => {
      live = false;
    };
  }, [yearId, version]);
  return { data, error, reload: () => setVersion((v) => v + 1) };
}

/**
 * Filières et classes sur un seul écran (D-110) : créer une filière, ajouter une classe, renommer d'un clic, importer
 * depuis Excel, voir les étudiants d'une filière ou d'une classe.
 */
export function ProgramsHub() {
  const canManage = useCan('academics.structure.manage');
  const canImportStudents = useCan('students.import.run');
  const canReadStudents = useCan('students.student.read');
  const tree = useAcademicTree();
  const { years, selected, loaded } = useYearOptions();
  const [picked, setPicked] = useState('');
  const yearId = picked || selected?.id || years[0]?.id || '';
  const year = years.find((y) => y.id === yearId);
  const openYear = year?.status === 'closed' ? undefined : year;
  const classes = useYearClasses(yearId);
  const counts = useApi<ClassCountsDto>(
    canReadStudents && yearId ? `/students/class-counts?academicYearId=${yearId}` : null,
  );
  const curricula = useApi<PaginatedResult<CurriculumSummary>>(
    yearId ? `/curricula?academicYearId=${yearId}&pageSize=100` : null,
  );
  const everything = useApi<PaginatedResult<ProgramDto>>(
    '/programs?includeArchived=true&pageSize=100&sort=name',
  );
  const [dialog, setDialog] = useState<'create' | 'import' | null>(null);
  const programs: HubProgram[] = programOptions(tree.data);
  const disabled = (everything.data?.data ?? []).filter((p) => p.archivedAt);
  const reload = () => {
    tree.reload();
    classes.reload();
    counts.reload();
    curricula.reload();
    everything.reload();
  };

  if ((tree.loading && !tree.data) || !loaded) return <Loading />;
  const failure = tree.error ?? classes.error;
  if (failure) return <LoadError message={failure.message} onRetry={reload} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:w-52">
          <SelectField
            label="Année des classes"
            value={yearId}
            onChange={(e) => setPicked(e.target.value)}
          >
            {years.length === 0 && <option value="">Aucune année</option>}
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
                {y.status === 'closed' ? ' (clôturée)' : ''}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex flex-wrap gap-2">
          {canImportStudents && (
            <Link
              href={`/etudiants/import${yearId ? `?annee=${yearId}` : ''}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-navy shadow-sm transition hover:border-primary hover:text-primary"
            >
              <FileSpreadsheet className="size-4" aria-hidden />
              Importer des étudiants
            </Link>
          )}
          {canManage && (
            <>
              <Button
                variant="secondary"
                icon={<FileSpreadsheet className="size-4" />}
                onClick={() => setDialog('import')}
              >
                Importer des filières
              </Button>
              <Button icon={<Plus className="size-4" />} onClick={() => setDialog('create')}>
                Nouvelle filière
              </Button>
            </>
          )}
        </div>
      </div>

      {years.length === 0 && (
        <Alert tone="warning">
          Aucune année académique : créez-la dans Établissement › Années académiques pour pouvoir
          ajouter des classes.
        </Alert>
      )}

      {programs.length === 0 ? (
        <Card>
          <EmptyState title="Aucune filière" icon={<GraduationCap className="size-5" />}>
            Créez la première avec « Nouvelle filière », ou déposez toute la liste avec « Importer
            des filières ».
          </EmptyState>
        </Card>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-2">
          {programs.map((p) => (
            <ProgramCard
              key={p.id}
              program={p}
              classes={(classes.data ?? []).filter((c) => c.programId === p.id)}
              counts={counts.data}
              curricula={(curricula.data?.data ?? []).filter((c) => c.programId === p.id)}
              year={year}
              openYear={openYear}
              editable={canManage}
              canEditClasses={canManage && openYear !== undefined}
              onChanged={reload}
            />
          ))}
        </div>
      )}

      {disabled.length > 0 && (
        <Card title="Filières désactivées" description="Leurs données sont conservées.">
          <ul className="divide-y divide-line">
            {disabled.map((p) => (
              <li key={p.id} className="group flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-muted">
                  {p.name} <span className="text-xs">({p.degreeName})</span>
                </span>
                {canManage && (
                  <RowActions
                    basePath="/programs"
                    id={p.id}
                    label={p.name}
                    archived
                    onEdit={() => undefined}
                    onDone={reload}
                    canDelete={false}
                  />
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Dialog
        open={dialog === 'create'}
        onClose={() => setDialog(null)}
        title="Nouvelle filière"
        wide
      >
        {dialog === 'create' && (
          <QuickProgramForm
            year={openYear}
            onCancel={() => setDialog(null)}
            onSaved={() => {
              setDialog(null);
              reload();
            }}
          />
        )}
      </Dialog>
      <ProgramsImportDialog
        open={dialog === 'import'}
        onClose={() => setDialog(null)}
        year={openYear}
        onSaved={reload}
      />
    </div>
  );
}

function ProgramCard({
  program,
  classes,
  counts,
  curricula,
  year,
  openYear,
  editable,
  canEditClasses,
  onChanged,
}: {
  program: HubProgram;
  classes: ClassDto[];
  /** Absent : l'utilisateur ne lit pas les dossiers des étudiants. */
  counts: ClassCountsDto | null;
  /** Programmes des cours (maquettes) de la filière pour l'année affichée. */
  curricula: CurriculumSummary[];
  year: AcademicYearOption | undefined;
  openYear: AcademicYearOption | undefined;
  editable: boolean;
  canEditClasses: boolean;
  onChanged: () => void;
}) {
  const toast = useToast();
  const router = useRouter();
  const canBuildCurriculum = useCan('academics.curriculum.manage');
  /** `null` : programme commun ; liste : spécialités encore sans programme. */
  const [creatingCurriculum, setCreatingCurriculum] = useState<{
    only?: SpecializationDto[];
  } | null>(null);
  // Spécialités lues seulement quand un programme existe déjà : il peut en manquer pour les autres.
  const detail = useApi<ProgramDetail>(
    canBuildCurriculum && openYear && curricula.length > 0 ? `/programs/${program.id}` : null,
  );
  const freeSpecializations = (detail.data?.specializations ?? []).filter(
    (s) => !s.archivedAt && !curricula.some((c) => c.specializationId === s.id),
  );
  const [adding, setAdding] = useState<LevelDto | null>(null);
  const [stopping, setStopping] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [changingType, setChangingType] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bulletins = programBulletins(program.degree, program.levels);
  const missing = missingLevels(program.degree, program.levels);
  const unassigned = counts?.unassigned[program.id] ?? 0;
  const total = classes.reduce((sum, c) => sum + (counts?.classes[c.id] ?? 0), unassigned);
  const studentsHref = (classId?: string) =>
    `/etudiants?${new URLSearchParams({
      ...(year ? { annee: year.id } : {}),
      formation: program.id,
      ...(classId ? { classe: classId } : {}),
    }).toString()}`;

  async function disable() {
    setBusy(true);
    setError(null);
    const res = await apiFetch(`/programs/${program.id}/archive`, { method: 'POST' });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    toast.success(`« ${program.name} » désactivée.`);
    setStopping(false);
    onChanged();
  }

  async function completeLevels() {
    setBusy(true);
    setError(null);
    for (const level of missing) {
      const res = await apiFetch(`/programs/${program.id}/levels`, { method: 'POST', body: level });
      if (!res.ok) {
        setBusy(false);
        return setError(res.error.message);
      }
    }
    setBusy(false);
    setCompleting(false);
    toast.success('Niveaux complétés.');
    onChanged();
  }

  return (
    <section className="flex flex-col rounded-xl border border-line bg-white shadow-card">
      <header className="space-y-3 border-b border-line p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-navy">
              <InlineEdit
                value={program.name}
                label="Nom de la filière"
                path={`/programs/${program.id}`}
                field="name"
                editable={editable}
                onSaved={onChanged}
              />
            </h2>
            <p className="mt-1 text-sm text-muted">
              {program.code} · {program.degreeName}
            </p>
          </div>
          {editable && (
            <button
              type="button"
              onClick={() => setStopping(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-danger/10 hover:text-danger"
            >
              <Power className="size-4" aria-hidden />
              Désactiver
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {counts && (
            <Link
              href={studentsHref()}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-3 py-1 font-medium text-primary hover:underline"
            >
              <Users className="size-4" aria-hidden />
              {plural(total, 'étudiant')}
            </Link>
          )}
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-navy"
            title={bulletins.map((b) => b.label).join(', ')}
          >
            <FileText className="size-4 text-muted" aria-hidden />
            {bulletins.length === 1 ? '1 seul bulletin' : `${bulletins.length} bulletins`}
          </span>
          {editable && (
            <button
              type="button"
              onClick={() => setChangingType(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 font-medium text-primary hover:border-primary hover:bg-primary-light"
            >
              <Pencil className="size-4" aria-hidden />
              Changer le type
            </button>
          )}
          {curricula.map((c) => (
            <Link
              key={c.id}
              href={`/academique/maquettes/${c.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 font-medium text-primary hover:border-primary hover:bg-primary-light"
              title="UE, matières, coefficients et crédits de l’année"
            >
              <LayoutList className="size-4" aria-hidden />
              Programme des cours{c.specializationName ? ` (${c.specializationName})` : ''}
              <span className="font-normal text-muted">· {plural(c.unitCount, 'UE')}</span>
            </Link>
          ))}
          {curricula.length === 0 && canBuildCurriculum && openYear && (
            <button
              type="button"
              onClick={() => setCreatingCurriculum({})}
              className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-warning px-3 py-1 font-medium text-navy hover:border-primary hover:bg-primary-light hover:text-primary"
              title="Sans programme des cours, pas de notes, de délibération ni de bulletin"
            >
              <Plus className="size-4" aria-hidden />
              Créer le programme des cours
            </button>
          )}
          {curricula.length > 0 && freeSpecializations.length > 0 && openYear && (
            <button
              type="button"
              onClick={() => setCreatingCurriculum({ only: freeSpecializations })}
              className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-line px-3 py-1 font-medium text-primary hover:border-primary hover:bg-primary-light"
              title={`Sans programme : ${freeSpecializations.map((s) => s.name).join(', ')}`}
            >
              <Plus className="size-4" aria-hidden />
              Programme d’une autre spécialité
            </button>
          )}
          {curricula.length === 0 && !canBuildCurriculum && year && (
            <Badge tone="warning">Pas de programme des cours en {year.name}</Badge>
          )}
          {unassigned > 0 && (
            <Badge tone="warning">{plural(unassigned, 'étudiant')} sans classe</Badge>
          )}
        </div>
      </header>

      {editable && missing.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-warning/10 px-4 py-3 text-sm text-navy sm:px-5">
          <span>Il manque {missing.map((l) => l.name).join(' et ')}.</span>
          <Button size="sm" variant="secondary" onClick={() => setCompleting(true)}>
            Compléter les niveaux
          </Button>
        </div>
      )}

      <div className="divide-y divide-line">
        {program.levels.length === 0 && (
          <p className="p-4 text-sm text-muted sm:p-5">
            Aucun niveau : ajoutez-les dans l’onglet « Diplômes et niveaux ».
          </p>
        )}
        {program.levels.map((level) => {
          const groups = classes.filter((c) => c.levelId === level.id);
          const periods = bulletins
            .filter((b) => b.levelId === level.id && b.label !== level.name)
            .map((b) => b.label);
          return (
            <div key={level.id} className="p-4 sm:px-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-navy">
                  {level.name}
                  {periods.length > 0 && (
                    <span className="ml-2 font-normal text-muted">{periods.join(' · ')}</span>
                  )}
                </h3>
                {canEditClasses && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Plus className="size-4" />}
                    onClick={() => setAdding(level)}
                    aria-label={`Ajouter une classe en ${level.name}`}
                  >
                    Classe
                  </Button>
                )}
              </div>
              {groups.length === 0 ? (
                <p className="mt-2 text-sm text-muted">
                  Aucune classe{year ? ` en ${year.name}` : ''}.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {groups.map((c) => {
                    const size = counts?.classes[c.id] ?? 0;
                    return (
                      <li
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 hover:bg-surface"
                      >
                        <div className="min-w-0 flex-1 text-sm">
                          <InlineEdit
                            value={c.name}
                            label="Nom de la classe"
                            path={`/classes/${c.id}`}
                            field="name"
                            editable={canEditClasses}
                            onSaved={onChanged}
                            className="font-medium text-navy"
                          />
                          <p className="text-xs text-muted">
                            {[c.code, c.specializationName, c.campusName]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        {counts && (
                          <Link
                            href={studentsHref(c.id)}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            {plural(size, 'étudiant')}
                            {c.capacity ? ` sur ${c.capacity} places` : ''}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <Dialog
        open={adding !== null}
        onClose={() => setAdding(null)}
        title={`Nouvelle classe — ${program.code} ${adding?.name ?? ''}`}
      >
        {adding && year && (
          <QuickClassForm
            program={program}
            level={adding}
            year={year}
            index={classes.filter((c) => c.levelId === adding.id).length}
            onCancel={() => setAdding(null)}
            onSaved={() => {
              setAdding(null);
              onChanged();
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={creatingCurriculum !== null}
        onClose={() => setCreatingCurriculum(null)}
        title={`Programme des cours — ${program.name}`}
      >
        {creatingCurriculum && openYear && (
          <NewCurriculumForm
            programs={[program]}
            years={[openYear]}
            defaultYearId={openYear.id}
            defaultProgramId={program.id}
            only={creatingCurriculum.only}
            onCancel={() => setCreatingCurriculum(null)}
            onSaved={(id) => router.push(`/academique/maquettes/${id}`)}
          />
        )}
      </Dialog>
      <Dialog
        open={changingType}
        onClose={() => setChangingType(false)}
        title={`Type de formation — ${program.name}`}
      >
        {changingType && (
          <ProgramFormatForm
            program={program}
            current={programFormatOf(program.degree, program.levels)}
            onCancel={() => setChangingType(false)}
            onSaved={() => {
              setChangingType(false);
              onChanged();
            }}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={completing}
        title={`Compléter « ${program.name} »`}
        message={`${missing.map((l) => l.name).join(' et ')} : ces niveaux seront ajoutés et la filière aura tous ses bulletins. Attention : la moyenne du cursus et le diplôme demanderont alors les résultats de tous les semestres. Ne complétez pas une filière dont les premières années n’ont pas été enregistrées dans EDUCORE et dont les diplômes restent à délivrer.`}
        confirmLabel="Compléter les niveaux"
        loading={busy}
        error={error && <Alert tone="error">{error}</Alert>}
        onConfirm={() => void completeLevels()}
        onClose={() => {
          setCompleting(false);
          setError(null);
        }}
      />
      <ConfirmDialog
        open={stopping}
        title={`Désactiver « ${program.name} »`}
        message="La filière ne sera plus proposée dans l’application. Ses étudiants, ses classes, ses notes et ses paiements sont conservés. Vous pourrez la restaurer en bas de cette page."
        confirmLabel="Désactiver"
        danger
        loading={busy}
        error={error && <Alert tone="error">{error}</Alert>}
        onConfirm={() => void disable()}
        onClose={() => {
          setStopping(false);
          setError(null);
        }}
      />
    </section>
  );
}
