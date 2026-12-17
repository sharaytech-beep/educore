'use client';

import {
  REPORT_CATEGORY_LABELS,
  type AcademicTreeDegree,
  type AcademicYearOption,
  type CampusOption,
  type CompareDto,
  type IndicatorValueDto,
  type ReportCategory,
  type ReportDto,
} from '@educore/validation';
import {
  BookOpenCheck,
  CalendarRange,
  FileDown,
  FileSpreadsheet,
  RefreshCw,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useCan, useMe } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { SectionTabs } from '@/components/ui/section-tabs';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { downloadFile, openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { YearBars } from './charts';
import { formatValue, frDate } from './format';
import { IndicatorBlock } from './indicator';

/** Onglets des rapports, dans l'URL française. */
export const REPORT_SECTIONS = {
  administratif: 'admin',
  pedagogique: 'academic',
  financier: 'finance',
} as const satisfies Record<string, ReportCategory>;

const PERMISSION = {
  admin: 'reporting.admin.read',
  academic: 'reporting.academic.read',
  finance: 'reporting.finance.read',
} as const;

const TAB_ICONS = { administratif: Users, pedagogique: BookOpenCheck, financier: Wallet };

export function useAllowedCategories(): ReportCategory[] {
  const me = useMe();
  return (Object.keys(PERMISSION) as ReportCategory[]).filter((c) =>
    me.permissions.includes(PERMISSION[c]),
  );
}

export function ReportTabs() {
  const allowed = useAllowedCategories();
  const tabs = (
    Object.entries(REPORT_SECTIONS) as Array<[keyof typeof REPORT_SECTIONS, ReportCategory]>
  )
    .filter(([, c]) => allowed.includes(c))
    .map(([slug, c]) => ({
      href: `/rapports/${slug}`,
      label: REPORT_CATEGORY_LABELS[c],
      icon: TAB_ICONS[slug],
    }));
  if (tabs.length > 0) {
    tabs.push({ href: '/rapports/comparatifs', label: 'Comparatifs annuels', icon: CalendarRange });
  }
  return <SectionTabs tabs={tabs} label="Rapports" />;
}

// ─── Filtres (dans l'URL : partageables et conservés d'un onglet à l'autre) ───

const PARAMS = {
  annee: 'academicYearId',
  campus: 'campusId',
  formation: 'programId',
  niveau: 'levelId',
  du: 'from',
  au: 'to',
} as const;

function useFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const values = Object.fromEntries(
    Object.keys(PARAMS).map((k) => [k, params.get(k) ?? '']),
  ) as Record<keyof typeof PARAMS, string>;
  const set = (patch: Partial<Record<keyof typeof PARAMS, string>>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
  };
  /** Requête de l'API (noms anglais), sans les filtres vides. */
  const api = (omit: Array<keyof typeof PARAMS> = []) => {
    const q = new URLSearchParams();
    for (const [k, apiKey] of Object.entries(PARAMS) as Array<[keyof typeof PARAMS, string]>) {
      if (values[k] && !omit.includes(k)) q.set(apiKey, values[k]);
    }
    return q;
  };
  return { values, set, api, raw: params.toString() };
}

function FilterBar({
  withYear = true,
  withPeriod = true,
}: {
  withYear?: boolean;
  withPeriod?: boolean;
}) {
  const { values, set } = useFilters();
  const years = useApi<{ years: AcademicYearOption[] }>('/academic-years/options');
  const campuses = useApi<{ campuses: CampusOption[] }>('/campuses/options');
  const canStructure = useCan('academics.structure.read');
  const tree = useApi<AcademicTreeDegree[]>(canStructure ? '/academics/tree' : null);
  const programs = useMemo(() => (tree.data ?? []).flatMap((d) => d.programs), [tree.data]);
  const levels = programs.find((p) => p.id === values.formation)?.levels ?? [];
  const active = Object.entries(values).some(([k, v]) => v && (withYear || k !== 'annee'));

  return (
    <div className="filter-row flex flex-wrap items-end gap-3 rounded-xl border border-line bg-white p-4 shadow-card">
      {withYear && (
        <SelectField
          label="Année"
          value={values.annee}
          onChange={(e) => set({ annee: e.target.value })}
        >
          <option value="">Année de travail</option>
          {(years.data?.years ?? []).map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
              {y.isCurrent ? ' (courante)' : ''}
            </option>
          ))}
        </SelectField>
      )}
      {(campuses.data?.campuses.length ?? 0) > 1 && (
        <SelectField
          label="Campus"
          value={values.campus}
          onChange={(e) => set({ campus: e.target.value })}
        >
          <option value="">Tous les campus</option>
          {campuses.data!.campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      )}
      {programs.length > 0 && (
        <SelectField
          label="Formation"
          value={values.formation}
          onChange={(e) => set({ formation: e.target.value, niveau: '' })}
        >
          <option value="">Toutes les formations</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
      )}
      {levels.length > 0 && (
        <SelectField
          label="Niveau"
          value={values.niveau}
          onChange={(e) => set({ niveau: e.target.value })}
        >
          <option value="">Tous les niveaux</option>
          {levels.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </SelectField>
      )}
      {withPeriod && (
        <>
          <Field
            label="Du"
            type="date"
            value={values.du}
            max={values.au || undefined}
            onChange={(e) => set({ du: e.target.value })}
          />
          <Field
            label="Au"
            type="date"
            value={values.au}
            min={values.du || undefined}
            onChange={(e) => set({ au: e.target.value })}
          />
        </>
      )}
      {active && (
        <Button
          variant="subtle"
          icon={<X className="size-4" />}
          onClick={() => set({ annee: '', campus: '', formation: '', niveau: '', du: '', au: '' })}
        >
          Effacer
        </Button>
      )}
    </div>
  );
}

function ExportButtons({ path, query }: { path: string; query: string }) {
  const canExport = useCan('reporting.export.run');
  const [busy, setBusy] = useState<'xlsx' | 'pdf' | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  if (!canExport) return null;
  async function run(kind: 'xlsx' | 'pdf') {
    setBusy(kind);
    setError(null);
    const url = `${path}/export/${kind}${query ? `?${query}` : ''}`;
    const result = kind === 'xlsx' ? await downloadFile(url) : await openPdf(url);
    setBusy(null);
    if (!result.ok) setError(result.error);
  }
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Button
          variant="secondary"
          loading={busy === 'xlsx'}
          icon={<FileSpreadsheet className="size-4" />}
          onClick={() => void run('xlsx')}
        >
          Excel
        </Button>
        <Button
          variant="secondary"
          loading={busy === 'pdf'}
          icon={<FileDown className="size-4" />}
          onClick={() => void run('pdf')}
        >
          PDF
        </Button>
      </div>
      {error && <p className="text-xs text-danger">{error.message}</p>}
    </div>
  );
}

function scopeText(scope: ReportDto['scope']) {
  return [
    scope.academicYear ? `Année ${scope.academicYear.name}` : 'Aucune année académique',
    `du ${frDate(scope.from)} au ${frDate(scope.to)}`,
    scope.campus,
    scope.program,
    scope.level,
  ]
    .filter(Boolean)
    .join(' · ');
}

// ─── Rapport d'une catégorie ──────────────────────────────────────────────────

export function ReportView({ category }: { category: ReportCategory }) {
  const filters = useFilters();
  const query = filters.api().toString();
  const path = `/reporting/reports/${category}`;
  const { data, error, loading, reload, mutate } = useApi<ReportDto>(
    `${path}${query ? `?${query}` : ''}`,
  );
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    const q = new URLSearchParams(query);
    q.set('refresh', '1');
    const res = await apiFetch<ReportDto>(`${path}?${q}`);
    setRefreshing(false);
    if (res.ok) mutate(res.data);
  }

  const groups = useMemo(() => {
    const list = data?.indicators ?? [];
    const is = (v: IndicatorValueDto, kinds: string[]) => kinds.includes(v.result.kind);
    return {
      metrics: list.filter((v) => is(v, ['metric'])),
      charts: list.filter((v) => is(v, ['breakdown', 'series'])),
      tables: list.filter((v) => is(v, ['table', 'list'])),
    };
  }, [data]);

  return (
    <div className="space-y-6">
      <FilterBar />
      {loading && !data ? (
        <Loading label="Calcul du rapport…" />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data ? (
        <div className={cn('space-y-6', loading && 'opacity-60 transition-opacity')}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-medium text-navy">{scopeText(data.scope)}</p>
              <p className="mt-0.5 text-xs text-muted">
                Données lues en base, calculées à{' '}
                {new Intl.DateTimeFormat('fr-FR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Africa/Dakar',
                }).format(new Date(data.computedAt))}
                {' · '}
                <button
                  type="button"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:opacity-50"
                  onClick={() => void refresh()}
                  disabled={refreshing}
                >
                  <RefreshCw className={cn('size-3', refreshing && 'animate-spin')} aria-hidden />
                  Actualiser
                </button>
              </p>
            </div>
            <ExportButtons path={path} query={query} />
          </div>
          {data.scope.academicYear === null && (
            <Alert tone="info">
              Créez une année académique pour obtenir les indicateurs de l’année (effectifs,
              résultats, factures).
            </Alert>
          )}
          {groups.metrics.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {groups.metrics.map((v) => (
                <IndicatorBlock key={v.code} value={v} />
              ))}
            </div>
          )}
          {groups.charts.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-2">
              {groups.charts.map((v) => (
                <IndicatorBlock key={v.code} value={v} />
              ))}
            </div>
          )}
          {groups.tables.map((v) => (
            <IndicatorBlock key={v.code} value={v} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ─── Comparatif annuel ────────────────────────────────────────────────────────

export function CompareView() {
  const allowed = useAllowedCategories();
  const filters = useFilters();
  const years = useApi<{ years: AcademicYearOption[] }>('/academic-years/options');
  const [category, setCategory] = useState<ReportCategory>(allowed[0] ?? 'admin');
  const all = years.data?.years ?? [];
  const [picked, setPicked] = useState<string[] | null>(null);
  // Par défaut : les trois années les plus récentes (la liste est triée de la plus récente à la plus ancienne).
  const chosen = picked ?? all.slice(0, 3).map((y) => y.id);
  const query = new URLSearchParams(filters.api(['annee']));
  query.set('category', category);
  query.set('years', chosen.join(','));
  const ready = chosen.length >= 2;
  const { data, error, loading, reload } = useApi<CompareDto>(
    ready ? `/reporting/compare?${query}` : null,
  );
  const [focus, setFocus] = useState<string | null>(null);
  const focused = data?.rows.find((r) => r.code === focus) ?? data?.rows[0];

  if (years.loading && !years.data) return <Loading />;
  if (all.length < 2) {
    return (
      <EmptyState title="Une seule année académique">
        Le comparatif annuel s’affiche dès que l’établissement a au moins deux années.
      </EmptyState>
    );
  }

  const toggle = (id: string) =>
    setPicked(chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id].slice(-6));

  return (
    <div className="space-y-6">
      <div className="filter-row flex flex-wrap items-end gap-4 rounded-xl border border-line bg-white p-4 shadow-card">
        <SelectField
          label="Rapport"
          value={category}
          onChange={(e) => setCategory(e.target.value as ReportCategory)}
        >
          {allowed.map((c) => (
            <option key={c} value={c}>
              {REPORT_CATEGORY_LABELS[c]}
            </option>
          ))}
        </SelectField>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-navy">Années (2 à 6)</legend>
          <div className="flex flex-wrap gap-2">
            {all.map((y) => {
              const on = chosen.includes(y.id);
              return (
                <button
                  key={y.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(y.id)}
                  className={cn(
                    'h-10 rounded-lg border px-3 text-sm font-medium transition-colors',
                    on
                      ? 'border-primary bg-primary-light text-primary'
                      : 'border-line bg-white text-muted hover:text-navy',
                  )}
                >
                  {y.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
      <FilterBar withYear={false} />

      {!ready ? (
        <Alert tone="info">Choisissez au moins deux années à comparer.</Alert>
      ) : loading && !data ? (
        <Loading label="Calcul du comparatif…" />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data ? (
        <div className="space-y-6">
          <div className="flex justify-end">
            <ExportButtons path="/reporting/compare" query={query.toString()} />
          </div>
          {focused && (
            <Card
              title={focused.label}
              description="Valeur de chaque année, à périmètre identique."
              actions={
                <SelectField
                  label="Indicateur"
                  value={focused.code}
                  onChange={(e) => setFocus(e.target.value)}
                >
                  {data.rows.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label}
                    </option>
                  ))}
                </SelectField>
              }
            >
              <YearBars
                years={data.years.map((y) => y.name)}
                values={focused.values}
                unit={focused.unit}
              />
            </Card>
          )}
          <Card title="Tous les indicateurs">
            <div className="relative -mx-1 overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="px-2 py-2 font-medium">Indicateur</th>
                    {data.years.map((y) => (
                      <th key={y.id} className="px-2 py-2 text-right font-medium">
                        {y.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.rows.map((r) => (
                    <tr
                      key={r.code}
                      className={cn(
                        'cursor-pointer hover:bg-surface',
                        r.code === focused?.code && 'bg-primary-light/60',
                      )}
                      onClick={() => setFocus(r.code)}
                    >
                      <td className="px-2 py-2 font-medium text-navy">{r.label}</td>
                      {r.values.map((v, i) => (
                        <td key={i} className="px-2 py-2 text-right tabular-nums text-navy">
                          {formatValue(v, r.unit)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
