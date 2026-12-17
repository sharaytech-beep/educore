'use client';

import {
  ACADEMIC_PERIOD_TYPE_LABELS,
  REPORT_CATEGORY_LABELS,
  type DashboardDto,
  type DashboardWidgetDto,
} from '@educore/validation';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  LayoutGrid,
  PieChart,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { AnalysisView } from './analysis';
import { frDate } from './format';
import { IndicatorBlock } from './indicator';

const SPAN: Record<DashboardWidgetDto['size'], string> = {
  kpi: 'col-span-1',
  chart: 'col-span-1 sm:col-span-2',
  wide: 'col-span-1 sm:col-span-2 xl:col-span-4',
};

type View = 'analysis' | 'mine';
const VIEW_KEY = 'educore.dashboard.view';
const VIEWS: Array<{ key: View; label: string; icon: typeof PieChart }> = [
  { key: 'analysis', label: 'Analyse', icon: PieChart },
  { key: 'mine', label: 'Mes cartes', icon: LayoutGrid },
];

/**
 * Tableau de bord principal (PRD §5, module 18), en deux vues : l'analyse (tous les indicateurs autorisés,
 * par domaine, en graphiques) et les cartes choisies et ordonnées par l'utilisateur. La vue est mémorisée.
 */
export function DashboardBoard() {
  const [view, setView] = useState<View>('analysis');
  useEffect(() => {
    const saved = window.localStorage.getItem(VIEW_KEY);
    if (saved === 'mine' || saved === 'analysis') setView(saved);
  }, []);
  function choose(next: View) {
    setView(next);
    window.localStorage.setItem(VIEW_KEY, next);
  }
  return (
    <div className="space-y-4 sm:space-y-6">
      <div
        role="tablist"
        aria-label="Vue du tableau de bord"
        className="inline-flex gap-1 rounded-xl border border-line bg-white p-1 shadow-card"
      >
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            onClick={() => choose(v.key)}
            className={cn(
              'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
              view === v.key
                ? 'bg-primary text-white shadow-sm'
                : 'text-muted hover:bg-surface hover:text-navy',
            )}
          >
            <v.icon className="size-4" aria-hidden />
            {v.label}
          </button>
        ))}
      </div>
      <Board key={view} view={view} />
    </div>
  );
}

function Board({ view }: { view: View }) {
  const query = view === 'analysis' ? '?view=analysis' : '';
  const { data, error, loading, reload, mutate } = useApi<DashboardDto>(`/dashboard${query}`);
  const [editing, setEditing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();

  async function refresh() {
    setRefreshing(true);
    const res = await apiFetch<DashboardDto>(
      `/dashboard?refresh=1${view === 'analysis' ? '&view=analysis' : ''}`,
    );
    setRefreshing(false);
    if (res.ok) mutate(res.data);
    else toast.error(res.error.message);
  }

  if (loading && !data) return <Loading label="Calcul des indicateurs…" />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  const computedAt = data.widgets.map((w) => w.computedAt).sort()[0];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:gap-3">
        <p className="text-sm text-muted">
          {data.academicYear ? `Année ${data.academicYear.name}` : 'Aucune année académique'}
          {computedAt &&
            ` · calculé à ${new Intl.DateTimeFormat('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'Africa/Dakar',
            }).format(new Date(computedAt))}`}
        </p>
        <div className="flex flex-wrap gap-2">
          {data.canOpenReports && (
            <Link
              href="/rapports"
              className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium text-primary hover:bg-primary-light"
            >
              <BarChart3 className="size-4" aria-hidden />
              Rapports détaillés
            </Link>
          )}
          <Button
            variant="secondary"
            icon={<RefreshCw className="size-4" />}
            loading={refreshing}
            onClick={() => void refresh()}
          >
            Actualiser
          </Button>
          {view === 'mine' && data.available.length > 0 && (
            <Button
              variant="secondary"
              icon={<SlidersHorizontal className="size-4" />}
              onClick={() => setEditing(true)}
            >
              Personnaliser
            </Button>
          )}
        </div>
      </div>

      {view === 'analysis' ? (
        data.widgets.length === 0 ? (
          <EmptyState title="Aucun indicateur pour votre rôle">
            Les indicateurs apparaissent selon les droits de votre rôle.
          </EmptyState>
        ) : (
          <AnalysisView data={data} />
        )
      ) : data.widgets.length === 0 ? (
        <EmptyState
          title={
            data.available.length ? 'Aucune carte affichée' : 'Aucun indicateur pour votre rôle'
          }
          action={
            data.available.length > 0 && (
              <Button onClick={() => setEditing(true)}>Choisir mes cartes</Button>
            )
          }
        >
          {data.available.length
            ? 'Choisissez les indicateurs à suivre sur votre tableau de bord.'
            : 'Les indicateurs apparaissent selon les droits de votre rôle.'}
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {data.widgets.map((w) => (
            <div key={w.code} className={cn(SPAN[w.size], 'min-w-0')}>
              <IndicatorBlock value={w} />
            </div>
          ))}
        </div>
      )}

      {data.academicYear && <YearCalendar year={data.academicYear} />}

      {editing && (
        <CustomizeDialog
          data={data}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            mutate(next);
            setEditing(false);
            toast.success('Tableau de bord enregistré.');
          }}
        />
      )}
    </div>
  );
}

function YearCalendar({ year }: { year: NonNullable<DashboardDto['academicYear']> }) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dakar' }).format(new Date());
  const periods = year.periods.filter((p) => p.endDate >= today).slice(0, 4);
  return (
    <Card
      title="Calendrier de l’année"
      description={`${year.name} · du ${frDate(year.startDate)} au ${frDate(year.endDate)}`}
      actions={
        <Link
          href="/etablissement/annees"
          className="text-sm font-medium text-primary hover:underline"
        >
          Gérer
        </Link>
      }
    >
      {periods.length === 0 ? (
        <p className="text-sm text-muted">Aucune période à venir.</p>
      ) : (
        <ol className="grid gap-3 md:grid-cols-2">
          {periods.map((p) => {
            const ongoing = p.startDate <= today && today <= p.endDate;
            return (
              <li key={p.id} className="flex items-center gap-4 rounded-lg border border-line p-3">
                <div className="flex w-14 shrink-0 flex-col items-center rounded-md bg-primary-light py-1.5 text-primary">
                  <span className="text-[10px] font-semibold uppercase">
                    {new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' }).format(
                      new Date(`${p.startDate}T00:00:00Z`),
                    )}
                  </span>
                  <span className="text-lg font-semibold leading-none">
                    {p.startDate.slice(8, 10)}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-navy">{p.name}</p>
                  <p className="text-xs text-muted">
                    {ACADEMIC_PERIOD_TYPE_LABELS[p.type]} · du {frDate(p.startDate)} au{' '}
                    {frDate(p.endDate)}
                  </p>
                </div>
                {ongoing && (
                  <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
                    En cours
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

const SIZE_LABELS = { kpi: 'Chiffre', chart: 'Graphique', wide: 'Liste ou tableau' } as const;

function CustomizeDialog({
  data,
  onClose,
  onSaved,
}: {
  data: DashboardDto;
  onClose: () => void;
  onSaved: (next: DashboardDto) => void;
}) {
  const [chosen, setChosen] = useState<string[]>(data.widgets.map((w) => w.code));
  const [saving, setSaving] = useState<'save' | 'reset' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const byCode = useMemo(() => new Map(data.available.map((a) => [a.code, a])), [data.available]);
  const others = data.available.filter((a) => !chosen.includes(a.code));

  function move(index: number, by: -1 | 1) {
    const next = [...chosen];
    const target = index + by;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setChosen(next);
  }

  async function submit(reset: boolean) {
    setSaving(reset ? 'reset' : 'save');
    setError(null);
    const res = reset
      ? await apiFetch<DashboardDto>('/dashboard/layout', { method: 'DELETE' })
      : await apiFetch<DashboardDto>('/dashboard/layout', {
          method: 'PUT',
          body: { widgets: chosen },
        });
    setSaving(null);
    if (res.ok) onSaved(res.data);
    else setError(res.error.message);
  }

  return (
    <Dialog open onClose={onClose} title="Personnaliser le tableau de bord" wide>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-navy">
            Cartes affichées <span className="font-normal text-muted">({chosen.length})</span>
          </h3>
          {chosen.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-4 text-sm text-muted">
              Aucune carte : ajoutez-en depuis la liste.
            </p>
          ) : (
            <ol className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-1">
              {chosen.map((code, i) => {
                const a = byCode.get(code);
                if (!a) return null;
                return (
                  <li
                    key={code}
                    className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2"
                  >
                    <span className="w-5 text-xs tabular-nums text-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-navy">
                        {a.label}
                      </span>
                      <span className="text-xs text-muted">
                        {REPORT_CATEGORY_LABELS[a.category]} · {SIZE_LABELS[a.size]}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="rounded p-1 text-muted hover:bg-surface hover:text-navy disabled:opacity-30"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      aria-label={`Monter ${a.label}`}
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      className="rounded p-1 text-muted hover:bg-surface hover:text-navy disabled:opacity-30"
                      onClick={() => move(i, 1)}
                      disabled={i === chosen.length - 1}
                      aria-label={`Descendre ${a.label}`}
                    >
                      <ArrowDown className="size-4" />
                    </button>
                    <button
                      type="button"
                      className="rounded px-2 py-1 text-xs font-medium text-danger hover:bg-danger/10"
                      onClick={() => setChosen(chosen.filter((c) => c !== code))}
                    >
                      Retirer
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold text-navy">Autres cartes disponibles</h3>
          {others.length === 0 ? (
            <p className="text-sm text-muted">Toutes vos cartes sont affichées.</p>
          ) : (
            <ul className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-1">
              {others.map((a) => (
                <li
                  key={a.code}
                  className="flex items-center gap-2 rounded-lg border border-line px-3 py-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-navy">{a.label}</span>
                    <span className="block truncate text-xs text-muted" title={a.description}>
                      {REPORT_CATEGORY_LABELS[a.category]} · {a.description}
                    </span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => setChosen([...chosen, a.code])}>
                    Ajouter
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {error && <p className="mt-4 text-sm text-danger">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-between gap-2">
        <Button
          variant="subtle"
          icon={<RotateCcw className="size-4" />}
          loading={saving === 'reset'}
          onClick={() => void submit(true)}
        >
          Cartes par défaut
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={saving === 'save'} onClick={() => void submit(false)}>
            Enregistrer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
