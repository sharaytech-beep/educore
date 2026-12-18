'use client';

import {
  DELIBERATION_DECISION_LABELS,
  DELIBERATION_SESSIONS,
  DELIBERATION_SESSION_LABELS,
  DELIBERATION_STATUS_LABELS,
  programBulletins,
  type AcademicYearOption,
  type AssessmentComponentsDto,
  type ClassDto,
  type DeliberationDetail,
  type DeliberationDto,
  type DeliberationSheetDto,
  type DeliberationStatus,
  type PaginatedResult,
  type StudentListItem,
  type ResultMarksDto,
  type StudentResultDto,
} from '@educore/validation';
import {
  ArrowRight,
  Award,
  CalendarRange,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  FileText,
  Gavel,
  GraduationCap,
  Layers,
  Plus,
  Settings2,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { programOptions, useAcademicTree, useYearOptions } from '@/components/academics/shared';
import { CursusDocuments } from '@/components/deliberations/attestations';
import { RedoDocumentsButton } from '@/components/deliberations/redo-documents';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { openPdf } from '@/lib/download';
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

/**
 * Délibérations rangées comme l'école les cherche : année → niveau (Licence 1, Master 1…) → filière (classe) →
 * semestres et année, avec les relevés de chaque étudiant. L'état de la navigation est dans l'URL (retour arrière).
 * `documents` : entrée « Relevés et diplômes » du menu, sans les actions de gestion.
 */
export function DeliberationsList({ documents = false }: { documents?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const canManage = useCan('deliberations.deliberation.manage') && !documents;
  const canImport = useCan('deliberations.history.import') && !documents;
  const { years, selected, loaded } = useYearOptions();
  const yearId = params.get('annee') ?? selected?.id ?? years[0]?.id ?? '';
  const level = params.get('niveau');
  const classId = params.get('classe');
  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    router.push(`${pathname}?${next.toString()}`);
  };
  const classesQuery = useApi<PaginatedResult<ClassDto>>(
    loaded && yearId
      ? `/classes?pageSize=100&sort=name&includeArchived=true&academicYearId=${yearId}`
      : null,
  );
  const { data, error, loading, reload } = useApi<PaginatedResult<DeliberationDto>>(
    loaded && yearId ? `/deliberations?pageSize=100&academicYearId=${yearId}` : null,
  );
  const [creating, setCreating] = useState(false);
  const classes = useMemo(() => classesQuery.data?.data ?? [], [classesQuery.data]);
  const rows = useMemo(() => data?.data ?? [], [data]);
  const byClass = useMemo(() => {
    const map = new Map<string, DeliberationDto[]>();
    for (const d of rows) map.set(d.classId, [...(map.get(d.classId) ?? []), d]);
    return map;
  }, [rows]);
  const levels = useMemo(() => {
    const map = new Map<string, ClassDto[]>();
    for (const c of classes) map.set(c.levelName, [...(map.get(c.levelName) ?? []), c]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }));
  }, [classes]);

  if (!loaded || (loading && !data)) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (years.length === 0) {
    return (
      <EmptyState icon={<Gavel className="size-5" />} title="Aucune année académique">
        Créez d’abord les années dans Établissement → Années académiques.
      </EmptyState>
    );
  }
  const year = years.find((y) => y.id === yearId);
  const klass = classes.find((c) => c.id === classId);

  return (
    <div className="space-y-5">
      {documents && !klass && <StudentSearch />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Année académique">
          {years.map((y) => (
            <button
              key={y.id}
              type="button"
              role="tab"
              aria-selected={y.id === yearId}
              onClick={() => go({ annee: y.id, niveau: null, classe: null })}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                y.id === yearId
                  ? 'border-primary bg-primary text-white'
                  : 'border-line bg-white text-navy hover:border-primary'
              }`}
            >
              {y.name}
            </button>
          ))}
        </div>
        {(canManage || canImport) && (
          <div className="flex flex-wrap gap-2">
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

      {klass && (
        <nav aria-label="Navigation" className="flex flex-wrap items-center gap-1 text-sm">
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => go({ niveau: null, classe: null, onglet: null })}
          >
            {year?.name ?? 'Année'}
          </button>
          <ChevronRight className="size-4 text-muted" aria-hidden />
          <span className="font-semibold text-navy">
            {klass.levelName} — {klass.programName}
          </span>
        </nav>
      )}

      {klass ? (
        <ClassView
          klass={klass}
          deliberations={byClass.get(klass.id) ?? []}
          documents={documents}
          tab={params.get('onglet') ?? 'releves'}
          onTab={(onglet) => go({ onglet })}
          documentsHref={`/releves?${new URLSearchParams({ annee: yearId, niveau: level ?? '', classe: klass.id }).toString()}`}
        />
      ) : levels.length === 0 ? (
        <EmptyState icon={<Gavel className="size-5" />} title="Aucune classe cette année">
          Les délibérations sont rangées par niveau et par filière. Créez les classes de l’année (
          Scolarité → Filières et classes) ou importez une promotion passée.
        </EmptyState>
      ) : documents ? (
        <BulletinsByProgram
          classes={classes}
          byClass={byClass}
          years={years}
          year={year}
          onOpen={(c) =>
            go({ annee: c.academicYearId, niveau: c.levelName, classe: c.id, onglet: 'releves' })
          }
        />
      ) : (
        // Toutes les filières de l'année, rangées par niveau : un seul clic pour ouvrir une filière.
        <div className="space-y-6">
          {levels.map(([name, list]) => (
            <section key={name} className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
                <Layers className="size-4" aria-hidden />
                {name}
              </h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {list.map((c) => (
                  <Tile
                    key={c.id}
                    title={c.programName}
                    subtitle={[c.name, c.specializationName, c.campusName]
                      .filter(Boolean)
                      .join(' · ')}
                    count={byClass.get(c.id)?.length ?? 0}
                    onClick={() => go({ niveau: name, classe: c.id, onglet: null })}
                  />
                ))}
              </div>
            </section>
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

/** « 2022-2023 » → 2022 ; `null` si le nom ne contient pas d'année. */
const startYear = (name: string | undefined) => {
  const found = /\d{4}/.exec(name ?? '');
  return found ? Number(found[0]) : null;
};

/** Classes et délibérations d'autres années, pour suivre une promotion d'une année à l'autre. */
function useOtherYears(yearIds: string[]) {
  const key = yearIds.join(',');
  const [state, setState] = useState<{
    key: string;
    failed: boolean;
    classes: ClassDto[];
    byClass: Map<string, DeliberationDto[]>;
  }>({ key: '', failed: false, classes: [], byClass: new Map() });
  useEffect(() => {
    if (!key) return;
    let live = true;
    void Promise.all(
      key
        .split(',')
        .map((id) =>
          Promise.all([
            apiFetch<PaginatedResult<ClassDto>>(
              `/classes?pageSize=100&sort=name&includeArchived=true&academicYearId=${id}`,
            ),
            apiFetch<PaginatedResult<DeliberationDto>>(
              `/deliberations?pageSize=100&academicYearId=${id}`,
            ),
          ]),
        ),
    ).then((results) => {
      if (!live) return;
      const byClass = new Map<string, DeliberationDto[]>();
      const classes: ClassDto[] = [];
      let failed = false;
      for (const [classesRes, rowsRes] of results) {
        if (classesRes.ok) classes.push(...classesRes.data.data);
        if (rowsRes.ok) {
          for (const d of rowsRes.data.data) {
            byClass.set(d.classId, [...(byClass.get(d.classId) ?? []), d]);
          }
        }
        failed ||= !classesRes.ok || !rowsRes.ok;
      }
      setState({ key, failed, classes, byClass });
    });
    return () => {
      live = false;
    };
  }, [key]);
  return { ...state, loading: key !== '' && state.key !== key };
}

/**
 * Relevés et diplômes : une carte par filière avec tous les bulletins de son cursus (6 pour une licence, un seul pour
 * une formation de 10 mois). Un bulletin vert est prêt à imprimer ; il ouvre la classe du niveau. Un niveau sans classe
 * dans l'année choisie est cherché dans l'année où la même promotion l'a suivi (L1 en 2022-2023 → L2 en 2023-2024).
 */
function BulletinsByProgram({
  classes,
  byClass: currentByClass,
  years,
  year,
  onOpen,
}: {
  classes: ClassDto[];
  byClass: Map<string, DeliberationDto[]>;
  years: AcademicYearOption[];
  year: AcademicYearOption | undefined;
  onOpen: (klass: ClassDto) => void;
}) {
  const tree = useAcademicTree();
  const known = new Map(programOptions(tree.data).map((p) => [p.id, p]));
  const programs = [...new Map(classes.map((c) => [c.programId, c.programName])).entries()].sort(
    ([, a], [, b]) => a.localeCompare(b, 'fr'),
  );
  const start = startYear(year?.name);
  const latest = Math.max(...years.map((y) => startYear(y.name) ?? 0));
  /** Année où la promotion du premier niveau présent a suivi (ou suivra) le niveau de rang `rank`. */
  const cohortYear = (programId: string, rank: number) => {
    const program = known.get(programId);
    if (!program || start === null) return null;
    const present = program.levels.filter((l) =>
      classes.some((c) => c.programId === programId && c.levelId === l.id),
    );
    if (present.length === 0) return null;
    const from = start + rank - Math.min(...present.map((l) => l.rank));
    return { from, year: years.find((y) => startYear(y.name) === from) };
  };
  const wantedYears = [
    ...new Set(
      programs.flatMap(([programId]) =>
        (known.get(programId)?.levels ?? [])
          .filter((l) => !classes.some((c) => c.levelId === l.id))
          .flatMap((l) => cohortYear(programId, l.rank)?.year?.id ?? []),
      ),
    ),
  ].sort();
  const others = useOtherYears(wantedYears);
  const byClass = new Map([...others.byClass, ...currentByClass]);
  if (tree.loading && !tree.data) return <Loading />;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-2">
      {programs.map(([programId, name]) => {
        const own = classes.filter((c) => c.programId === programId);
        const program = known.get(programId);
        // Filière désactivée sans aucun résultat : rien à imprimer, on ne l'affiche pas.
        if (!program && own.every((c) => !byClass.get(c.id)?.length)) return null;
        const bulletins = program ? programBulletins(program.degree, program.levels) : [];
        // Filière désactivée : seuls les niveaux de ses classes sont connus.
        const levels =
          program?.levels.map((l) => ({ id: l.id, name: l.name, rank: l.rank })) ??
          [...new Map(own.map((c) => [c.levelId, c.levelName])).entries()]
            .map(([id, levelName]) => ({ id, name: levelName, rank: 0 }))
            .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
        return (
          <Card
            key={programId}
            title={name}
            description={
              bulletins.length === 0
                ? undefined
                : bulletins.length === 1
                  ? 'Un seul bulletin'
                  : `${bulletins.length} bulletins`
            }
          >
            <ul className="divide-y divide-line">
              {levels.map((level) => {
                const here = own.filter((c) => c.levelId === level.id);
                const cohort = here.length === 0 ? cohortYear(programId, level.rank) : null;
                const groups =
                  here.length > 0
                    ? here
                    : others.classes.filter(
                        (c) => c.levelId === level.id && c.academicYearId === cohort?.year?.id,
                      );
                const yearName = cohort
                  ? (cohort.year?.name ?? `${cohort.from}-${cohort.from + 1}`)
                  : year?.name;
                return (
                  <li key={level.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-navy">
                      {level.name}
                      <span className="ml-2 font-normal text-muted">{yearName}</span>
                    </p>
                    {groups.length === 0 && (
                      <p className="text-sm text-muted">
                        {!cohort
                          ? 'Aucune classe cette année.'
                          : !cohort.year
                            ? cohort.from > latest
                              ? `À venir en ${yearName}.`
                              : `L’année ${yearName} n’existe pas encore dans l’application : créez-la dans Établissement.`
                            : others.loading
                              ? 'Chargement…'
                              : others.failed
                                ? `Les classes de ${yearName} n’ont pas pu être lues.`
                                : `Pas encore de classe en ${yearName}.`}
                      </p>
                    )}
                    {groups.map((c) => {
                      const ready = (byClass.get(c.id) ?? []).filter(
                        (d) =>
                          d.kind === 'period' &&
                          (d.status === 'validated' || d.status === 'published'),
                      );
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onOpen(c)}
                          className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2 text-left text-sm transition hover:border-primary hover:bg-primary-light"
                        >
                          <span className="min-w-0 flex-1 text-navy">{c.name}</span>
                          {bulletins
                            .filter((b) => b.levelId === level.id)
                            .map((b) => {
                              const done = ready.some((d) => d.periodIndex === b.periodIndex);
                              return (
                                <Badge key={b.periodIndex} tone={done ? 'success' : 'neutral'}>
                                  {b.label} {done ? '· prêt' : '· pas encore prêt'}
                                </Badge>
                              );
                            })}
                          <ChevronRight className="size-4 text-primary" aria-hidden />
                        </button>
                      );
                    })}
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

function Tile({
  title,
  subtitle,
  count,
  onClick,
}: {
  title: string;
  subtitle: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="text-left">
      <Card className="h-full transition hover:border-primary">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-navy">{title}</p>
            <p className="text-sm text-muted">{subtitle}</p>
          </div>
          <ChevronRight className="size-5 text-primary" aria-hidden />
        </div>
        <p className="mt-3 text-sm text-muted">
          {count > 0 ? `${count} délibération(s)` : 'Aucune délibération'}
        </p>
      </Card>
    </button>
  );
}

/** Couleur du point d'état (le statut est une information, pas un bouton). */
const DOT: Record<DeliberationStatus, string> = {
  entry: 'bg-slate-400',
  verification: 'bg-slate-400',
  entry_closed: 'bg-sky-500',
  computed: 'bg-sky-500',
  prepared: 'bg-sky-500',
  jury: 'bg-warning',
  decided: 'bg-warning',
  validated: 'bg-success',
  published: 'bg-success',
};

const order = (d: DeliberationDto) =>
  (d.kind === 'year' ? 100 : (d.periodIndex ?? 0)) * 2 + (d.session === 'retake' ? 1 : 0);

/** Onglets des documents d'une filière (menu « Relevés et diplômes »). */
const DOCUMENT_TABS = [
  { key: 'releves', label: 'Relevés de notes', icon: FileText },
  { key: 'attestations', label: 'Attestations de réussite', icon: Award },
  { key: 'diplomes', label: 'Diplômes', icon: GraduationCap },
] as const;

/**
 * Une filière. Délibérations : le travail du jury (cartes des semestres et de l'année) et un lien vers ses documents.
 * Relevés et diplômes : les documents, en trois onglets (relevés, attestations, diplômes).
 */
function ClassView({
  klass,
  deliberations,
  documents,
  tab,
  onTab,
  documentsHref,
}: {
  klass: ClassDto;
  deliberations: DeliberationDto[];
  documents: boolean;
  tab: string;
  onTab: (tab: string) => void;
  documentsHref: string;
}) {
  const sorted = [...deliberations].sort((a, b) => order(a) - order(b));
  const done = sorted.filter((d) => d.status === 'validated' || d.status === 'published');
  // Délibération annuelle retenue : la plus avancée (rattrapage après la session normale).
  const year = [...done].reverse().find((d) => d.kind === 'year');

  if (documents) {
    return (
      <div className="space-y-4">
        <div
          className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1 shadow-card"
          role="tablist"
          aria-label="Documents de la filière"
        >
          {DOCUMENT_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => onTab(t.key)}
              className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                tab === t.key
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-muted hover:bg-surface hover:text-navy'
              }`}
            >
              <t.icon className="size-4" aria-hidden />
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'attestations' || tab === 'diplomes' ? (
          year ? (
            <CursusDocuments
              key={`${year.id}-${tab}`}
              deliberationId={year.id}
              kind={tab === 'diplomes' ? 'diploma' : 'attestation'}
            />
          ) : (
            <EmptyState icon={<Award className="size-5" />} title="Pas encore disponible">
              Les attestations et les diplômes se délivrent une fois la délibération de l’année de
              cette filière validée.
            </EmptyState>
          )
        ) : done.some((d) => d.kind === 'period') ? (
          <StudentDocuments deliberations={done.filter((d) => d.kind === 'period')} />
        ) : (
          <EmptyState icon={<FileText className="size-5" />} title="Aucun relevé disponible">
            Les relevés se délivrent une fois la délibération du semestre validée.
          </EmptyState>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {done.length > 0 && (
        <Link
          href={documentsHref}
          className="group flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-light px-4 py-3 text-sm transition hover:border-primary"
        >
          <span className="flex items-center gap-3">
            <FileText className="size-5 text-primary" aria-hidden />
            <span>
              <span className="font-semibold text-navy">
                Relevés, attestations et diplômes de cette filière
              </span>
              <span className="block text-muted">
                Imprimer ou réimprimer les documents des étudiants.
              </span>
            </span>
          </span>
          <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
      {sorted.length === 0 ? (
        <EmptyState icon={<Gavel className="size-5" />} title="Aucune délibération">
          Une délibération réunit les notes validées d’une classe pour une période (ou l’année),
          calcule les résultats avec la règle de la formation et les soumet au jury.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((d) => (
            <Link
              key={d.id}
              href={`/deliberations/${d.id}`}
              className="group block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Card className="flex h-full flex-col transition group-hover:border-primary group-hover:shadow-md">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
                    {d.kind === 'year' ? (
                      <GraduationCap className="size-5" aria-hidden />
                    ) : (
                      <CalendarRange className="size-5" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-navy">{d.title}</p>
                    <p className="text-sm text-muted">{klass.name}</p>
                  </div>
                </div>
                <p className="mt-3 flex items-center gap-2 text-sm">
                  <span className={`size-2 rounded-full ${DOT[d.status]}`} aria-hidden />
                  <span className="text-navy">{DELIBERATION_STATUS_LABELS[d.status]}</span>
                  {d.reopenCount > 0 && (
                    <span className="text-xs text-warning">· rouverte {d.reopenCount} fois</span>
                  )}
                </p>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 text-sm">
                  <span className="text-muted">
                    {d.results > 0 ? `${d.results} étudiant(s)` : 'Résultats non calculés'}
                    {d.meetingAt && (
                      <>
                        {' · jury le '}
                        <DateDisplay value={d.meetingAt.slice(0, 10)} />
                      </>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 font-medium text-primary">
                    Ouvrir
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Relevés de chaque étudiant de la filière, un bouton par semestre, et l'attestation de l'année pour les admis :
 * un document déjà émis est retéléchargé avec son numéro (duplicata), sinon il est émis.
 */
function StudentDocuments({ deliberations }: { deliberations: DeliberationDto[] }) {
  const [sheets, setSheets] = useState<DeliberationSheetDto[] | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);
  const key = deliberations.map((d) => d.id).join(',');
  useEffect(() => {
    let live = true;
    setSheets(null);
    setLoadError(null);
    void Promise.all(
      deliberations.map((d) => apiFetch<DeliberationSheetDto>(`/deliberations/${d.id}/sheet`)),
    ).then((all) => {
      if (!live) return;
      const failed = all.find((r) => !r.ok);
      if (failed && !failed.ok) setLoadError(failed.error);
      else setSheets(all.flatMap((r) => (r.ok ? [r.data] : [])));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  // Une colonne par semestre (session retenue : rattrapage s'il existe) et une pour l'année.
  const columns = useMemo(() => {
    const map = new Map<string, DeliberationSheetDto>();
    for (const s of [...(sheets ?? [])].sort(
      (a, b) => order(a.deliberation) - order(b.deliberation),
    )) {
      map.set(`${s.deliberation.kind}-${s.deliberation.periodIndex ?? 0}`, s);
    }
    return [...map.values()];
  }, [sheets]);
  const students = useMemo(() => {
    const map = new Map<string, { matricule: string; firstName: string; lastName: string }>();
    for (const s of columns) for (const r of s.results) map.set(r.studentId, r);
    const needle = q.trim().toLocaleLowerCase('fr');
    return [...map.entries()]
      .filter(([, r]) =>
        needle
          ? `${r.matricule} ${r.lastName} ${r.firstName}`.toLocaleLowerCase('fr').includes(needle)
          : true,
      )
      .sort(([, a], [, b]) => a.matricule.localeCompare(b.matricule, 'fr', { numeric: true }));
  }, [columns, q]);

  if (deliberations.length === 0) return null;
  if (loadError) return <Alert tone="error">{loadError.message}</Alert>;
  if (!sheets) return <Loading />;

  async function open(id: string, path: string) {
    setBusy(id);
    setActionError(null);
    const result = await openPdf(path);
    setBusy(null);
    if (!result.ok) setActionError(result.error);
  }

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-semibold text-navy">Relevés des étudiants</h3>
          <p className="text-sm text-muted">
            Relevé de chaque semestre validé. Un relevé déjà émis est rouvert avec le même numéro
            (duplicata) ; aucun message n’est envoyé à l’étudiant.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-64">
            <Field
              label="Rechercher"
              value={q}
              placeholder="Matricule ou nom"
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <RedoDocumentsButton
            kind="bulletin"
            deliberationIds={deliberations.map((d) => d.id)}
            onDone={() => setVersion((v) => v + 1)}
          />
        </div>
      </div>
      {actionError && <Alert tone="error">{actionError.message}</Alert>}
      <Table>
        <THead>
          <Tr>
            <Th>Matricule</Th>
            <Th>Nom</Th>
            <Th>Prénom</Th>
            {columns.map((s) => (
              <Th key={s.deliberation.id}>{s.deliberation.periodLabel}</Th>
            ))}
          </Tr>
        </THead>
        <tbody>
          {students.map(([studentId, st]) => (
            <Tr key={studentId}>
              <Td className="font-medium text-navy">{st.matricule}</Td>
              <Td>{st.lastName}</Td>
              <Td>{st.firstName}</Td>
              {columns.map((s) => {
                const r = s.results.find((x) => x.studentId === studentId);
                const year = s.deliberation.kind === 'year';
                if (!r || (year && r.decision !== 'admitted')) {
                  return (
                    <Td key={s.deliberation.id} className="text-muted">
                      {r ? DELIBERATION_DECISION_LABELS[r.decision] : '—'}
                    </Td>
                  );
                }
                const id = `${s.deliberation.id}-${r.id}`;
                return (
                  <Td key={s.deliberation.id}>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={busy === id}
                      onClick={() =>
                        void open(
                          id,
                          `/deliberation-results/${r.id}/documents/${year ? 'attestation' : 'bulletin'}/file`,
                        )
                      }
                    >
                      <FileDown className="size-4" />
                      {year ? 'Attestation' : 'Relevé'}
                    </Button>
                  </Td>
                );
              })}
            </Tr>
          ))}
        </tbody>
      </Table>
    </Card>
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
            La maquette de cette classe n’a pas d’UE : créez-la d’abord (Filières et classes → «
            Programme des cours » sur la carte de la filière).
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

/**
 * Recherche d'un étudiant (nom ou matricule) et tous ses documents : relevé de chaque semestre validé ; pour une
 * année validée où il est admis, accès aux attestations et diplômes de sa filière.
 */
function StudentSearch() {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [chosen, setChosen] = useState<StudentListItem | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const found = useApi<PaginatedResult<StudentListItem>>(
    term.length >= 2 && !chosen ? `/students?pageSize=8&q=${encodeURIComponent(term)}` : null,
  );
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <Field
            label="Rechercher un étudiant"
            value={q}
            placeholder="Nom, prénom ou matricule"
            onChange={(e) => {
              setQ(e.target.value);
              setChosen(null);
            }}
            hint="Pour retrouver ou réimprimer les documents d’un étudiant, sans passer par sa promotion."
          />
        </div>
        {chosen && (
          <Button
            variant="secondary"
            onClick={() => {
              setChosen(null);
              setQ('');
            }}
          >
            Effacer
          </Button>
        )}
      </div>
      {!chosen &&
        term.length >= 2 &&
        (found.loading && !found.data ? (
          <Loading />
        ) : (found.data?.data ?? []).length === 0 ? (
          <p className="text-sm text-muted">Aucun étudiant trouvé.</p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {found.data!.data.map((st) => (
              <li key={st.id}>
                <button
                  type="button"
                  onClick={() => setChosen(st)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-surface"
                >
                  <span>
                    <span className="font-medium text-navy">
                      {st.lastName} {st.firstName}
                    </span>{' '}
                    <span className="text-muted">{st.matricule}</span>
                  </span>
                  <ChevronRight className="size-4 text-primary" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ))}
      {chosen && <StudentFile student={chosen} />}
    </Card>
  );
}

function StudentFile({ student }: { student: StudentListItem }) {
  const { data, error, loading, reload } = useApi<StudentResultDto[]>(
    `/students/${student.id}/results`,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  // Une ligne par délibération retenue : la session de rattrapage remplace la session normale.
  const rows = [...(data ?? [])]
    .sort((a, b) => (a.session === 'retake' ? 1 : 0) - (b.session === 'retake' ? 1 : 0))
    .reduce(
      (map, r) => map.set(`${r.classId}-${r.kind}-${r.periodLabel}`, r),
      new Map<string, StudentResultDto>(),
    );
  const list = [...rows.values()].sort(
    (a, b) =>
      a.academicYearName.localeCompare(b.academicYearName) ||
      (a.kind === 'year' ? 1 : 0) - (b.kind === 'year' ? 1 : 0) ||
      a.periodLabel.localeCompare(b.periodLabel, 'fr', { numeric: true }),
  );

  async function open(id: string) {
    setBusy(id);
    setActionError(null);
    const result = await openPdf(`/deliberation-results/${id}/documents/bulletin/file`);
    setBusy(null);
    if (!result.ok) setActionError(result.error);
  }

  return (
    <div className="space-y-2">
      <p className="font-semibold text-navy">
        {student.lastName} {student.firstName} · {student.matricule}
      </p>
      {actionError && <Alert tone="error">{actionError.message}</Alert>}
      {list.length > 0 && (
        <p className="text-sm text-muted">Cliquez sur un semestre pour voir ses notes.</p>
      )}
      {list.length === 0 ? (
        <p className="text-sm text-muted">Aucun résultat validé pour cet étudiant.</p>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Année</Th>
              <Th>Classe</Th>
              <Th>Période</Th>
              <Th>Décision</Th>
              <Th align="right">Document</Th>
            </Tr>
          </THead>
          <tbody>
            {list.map((r) => (
              <Fragment key={r.resultId}>
                <Tr
                  onClick={
                    r.kind === 'period'
                      ? () => setShown((x) => (x === r.resultId ? null : r.resultId))
                      : undefined
                  }
                >
                  <Td>{r.academicYearName}</Td>
                  <Td>{r.className}</Td>
                  <Td className="font-medium text-navy">
                    {r.kind === 'period' ? (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <ChevronRight
                          className={`size-4 transition-transform ${shown === r.resultId ? 'rotate-90' : ''}`}
                          aria-hidden
                        />
                        {r.periodLabel}
                      </span>
                    ) : (
                      r.periodLabel
                    )}
                  </Td>
                  <Td>{DELIBERATION_DECISION_LABELS[r.decision]}</Td>
                  <Td align="right">
                    {r.kind === 'period' ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busy === r.resultId}
                        onClick={(e) => {
                          e.stopPropagation();
                          void open(r.resultId);
                        }}
                      >
                        <FileDown className="size-4" />
                        Relevé
                      </Button>
                    ) : r.decision === 'admitted' ? (
                      <Link
                        href={`/releves?${new URLSearchParams({ annee: r.academicYearId, classe: r.classId, onglet: 'attestations' }).toString()}`}
                        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                      >
                        Attestation et diplôme
                        <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    ) : (
                      <span className="text-sm text-muted">—</span>
                    )}
                  </Td>
                </Tr>
                {shown === r.resultId && (
                  <tr>
                    <td colSpan={5} className="bg-surface px-3 py-3">
                      <ResultMarks resultId={r.resultId} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}

/** Notes d'un semestre (mêmes valeurs que le relevé) : UE, matières, moyenne, crédits et décision. */
function ResultMarks({ resultId }: { resultId: string }) {
  const { data, error, loading, reload } = useApi<ResultMarksDto>(
    `/deliberation-results/${resultId}/marks`,
  );
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  return (
    <div className="space-y-3 text-sm">
      {data.units.map((u) => (
        <div key={u.code} className="rounded-lg border border-line bg-white">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-3 py-2">
            <p className="font-semibold text-navy">
              UE {u.index} : {u.name} <span className="font-normal text-muted">({u.code})</span>
            </p>
            <p className="text-muted">
              Moyenne <b className="text-navy">{u.average}</b>/20 · Crédits{' '}
              <b className="text-navy">
                {u.creditsEarned}/{u.credits}
              </b>{' '}
              · <span className="text-navy">{u.statusLabel}</span>
              {u.retake && <> · 2e session {u.retake}</>}
            </p>
          </div>
          <ul className="divide-y divide-line">
            {u.subjects.map((sub) => (
              <li key={sub.code} className="flex justify-between gap-3 px-3 py-1.5">
                <span>
                  {sub.name} <span className="text-muted">({sub.code})</span>
                </span>
                <span className="tabular-nums font-medium text-navy">{sub.mark || '—'}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="rounded-lg bg-primary-light px-3 py-2 text-navy">
        Moyenne du semestre <b>{data.result.finalAverage}</b>/20 · Mention{' '}
        <b>{data.result.mention || '—'}</b> · Crédits{' '}
        <b>
          {data.result.creditsEarned}/{data.result.credits}
        </b>{' '}
        · Décision <b>{data.result.decisionLabel}</b>
      </p>
    </div>
  );
}
