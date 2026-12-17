'use client';

import type { DashboardDto, DashboardWidgetDto, IndicatorResult } from '@educore/validation';
import {
  ChevronDown,
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Building2,
  CalendarCheck,
  FileText,
  Layers,
  Table2,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { BarList, Donut, SeriesChart, Sparkline } from './charts';
import { delta, formatValue } from './format';
import { IndicatorBlock } from './indicator';

/** Domaines de la vue d'analyse, dans l'ordre renvoyé par l'API (module source de chaque indicateur). */
const DOMAINS: Record<string, { title: string; icon: LucideIcon; color: string; soft: string }> = {
  students: { title: 'Effectifs', icon: Users, color: '#670CD7', soft: '#F4EEFD' },
  admissions: { title: 'Admissions', icon: FileText, color: '#257DE0', soft: '#E9F2FC' },
  finance: { title: 'Finances', icon: Wallet, color: '#16A34A', soft: '#E8F6EC' },
  deliberations: { title: 'Résultats', icon: Award, color: '#F59E0B', soft: '#FEF5E4' },
  grades: { title: 'Notes', icon: BookOpen, color: '#DB2777', soft: '#FCE9F2' },
  attendance: { title: 'Présences', icon: CalendarCheck, color: '#0D9488', soft: '#E4F5F3' },
  academics: { title: 'Offre de formation', icon: Layers, color: '#6A4CE2', soft: '#EFECFC' },
  core: { title: 'Établissement et activité', icon: Building2, color: '#64748B', soft: '#F1F5F9' },
};
const OTHER = { title: 'Autres indicateurs', icon: Activity, color: '#64748B', soft: '#F1F5F9' };
const domain = (module: string) => DOMAINS[module] ?? OTHER;

/** Chiffres mis en avant en tête de page, avec la courbe qui les accompagne. */
const HEADLINES: Array<{ code: string; trend?: string }> = [
  { code: 'students.enrolled', trend: 'students.enrollment_trend' },
  { code: 'admissions.applications', trend: 'admissions.monthly' },
  { code: 'finance.collected', trend: 'finance.monthly' },
  { code: 'finance.recovery_rate' },
  { code: 'results.success_rate' },
  { code: 'attendance.presence_rate', trend: 'attendance.monthly' },
];

type Metric = Extract<IndicatorResult, { kind: 'metric' }>;
type Series = Extract<IndicatorResult, { kind: 'series' }>;
type Breakdown = Extract<IndicatorResult, { kind: 'breakdown' }>;

function DeltaPill({ w }: { w: DashboardWidgetDto }) {
  const r = w.result as Metric;
  const d = w.previous ? delta(r.value, w.previous.value, w.unit) : null;
  if (!d || !w.previous) return null;
  const Icon =
    d.direction === 'up' ? ArrowUpRight : d.direction === 'down' ? ArrowDownRight : ArrowRight;
  const tone =
    d.direction === 'up'
      ? 'bg-success/10 text-success'
      : d.direction === 'down'
        ? 'bg-danger/10 text-danger'
        : 'bg-surface text-muted';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold',
        tone,
      )}
      title={`${formatValue(w.previous.value, w.unit)} en ${w.previous.yearName}`}
    >
      <Icon className="size-3.5" aria-hidden />
      {d.label}
      <span className={'font-normal text-muted'}>&nbsp;vs {w.previous.yearName}</span>
    </span>
  );
}

/** Grande carte de synthèse : fond violet nuit, chiffre, écart avec l'an dernier, tendance. */
function HeadlineCard({ w, trend }: { w: DashboardWidgetDto; trend?: DashboardWidgetDto }) {
  const r = w.result as Metric;
  const points = trend?.result.kind === 'series' ? (trend.result as Series).points : [];
  const d = domain(w.module);
  const Icon = d.icon;
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-muted">{w.label}</span>
        <span className="grid size-8 place-items-center rounded-lg" style={{ background: d.soft }}>
          <Icon className="size-4" style={{ color: d.color }} aria-hidden />
        </span>
      </div>
      <p className="mt-2 text-xl font-bold sm:mt-3 sm:text-3xl tracking-tight tabular-nums text-navy">
        {formatValue(r.value, w.unit)}
      </p>
      <div className="mt-1.5 flex min-h-6 flex-wrap items-center gap-2">
        <DeltaPill w={w} />
        {r.hint && <span className="truncate text-xs text-muted">{r.hint}</span>}
      </div>
      {w.unit === 'percent' && r.value !== null ? (
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface">
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.min(100, Math.max(0, r.value))}%`, background: d.color }}
          />
        </div>
      ) : points.length > 1 ? (
        <div className="-mx-1 mt-2">
          <Sparkline points={points} color={d.color} filled={false} />
        </div>
      ) : null}
    </>
  );
  const classes =
    'relative block min-w-0 overflow-hidden rounded-2xl border border-line bg-white p-3.5 shadow-card sm:p-5';
  return w.href ? (
    <Link
      href={w.href}
      className={cn(classes, 'transition hover:-translate-y-0.5 hover:shadow-pop')}
    >
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

/** Chiffre d'un domaine : liseré de couleur, écart, barre de progression pour un taux. */
function KpiTile({ w }: { w: DashboardWidgetDto }) {
  const r = w.result as Metric;
  const d = domain(w.module);
  const body = (
    <>
      <p className="truncate text-xs font-medium uppercase tracking-wide text-muted">{w.label}</p>
      <p className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl tabular-nums text-navy">
        {formatValue(r.value, w.unit)}
      </p>
      {r.hint && <p className="mt-0.5 truncate text-xs text-muted">{r.hint}</p>}
      {w.unit === 'percent' && r.value !== null && (
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface">
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.min(100, Math.max(0, r.value))}%`, background: d.color }}
          />
        </div>
      )}
      <div className="mt-2">
        <DeltaPill w={w} />
      </div>
    </>
  );
  const classes =
    'block min-w-0 rounded-xl border border-l-4 border-line bg-white p-3.5 shadow-card sm:p-4';
  return w.href ? (
    <Link
      href={w.href}
      className={cn(classes, 'transition hover:shadow-pop')}
      style={{ borderLeftColor: d.color }}
      title={w.description}
    >
      {body}
    </Link>
  ) : (
    <div className={classes} style={{ borderLeftColor: d.color }} title={w.description}>
      {body}
    </div>
  );
}

function ChartCard({
  w,
  children,
  table,
}: {
  w: DashboardWidgetDto;
  children: ReactNode;
  table: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-line bg-white p-4 shadow-card sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-navy">
            {w.href ? (
              <Link href={w.href} className="hover:text-primary hover:underline">
                {w.label}
              </Link>
            ) : (
              w.label
            )}
          </h3>
          <p className="mt-0.5 text-xs text-muted max-sm:hidden">{w.description}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowTable(!showTable)}
          aria-pressed={showTable}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
            showTable
              ? 'border-primary bg-primary-light text-primary'
              : 'border-line text-muted hover:text-navy',
          )}
        >
          <Table2 className="size-3.5" aria-hidden />
          Données
        </button>
      </div>
      <div className="min-w-0 flex-1">{showTable ? table : children}</div>
    </section>
  );
}

function DataRows({ rows }: { rows: Array<[string, string, string?]> }) {
  return (
    <div className="max-h-64 overflow-y-auto">
      <table className="w-full text-sm">
        <tbody className="divide-y divide-line">
          {rows.map(([label, value, share], i) => (
            <tr key={i}>
              <td className="py-1.5 pr-2 text-navy">{label}</td>
              <td className="py-1.5 text-right font-medium tabular-nums text-navy">{value}</td>
              {share !== undefined && (
                <td className="w-16 py-1.5 text-right text-xs tabular-nums text-muted">{share}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Empty = () => (
  <p className="grid h-40 place-items-center text-center text-sm text-muted">
    Pas encore de données.
  </p>
);

/** Graphique d'un indicateur : anneau pour une répartition courte, barres sinon, courbe ou barres dans le temps. */
function AnalysisChart({ w }: { w: DashboardWidgetDto }) {
  const color = domain(w.module).color;
  if (w.result.kind === 'breakdown') {
    const r = w.result as Breakdown;
    const total = r.rows.reduce((s, x) => s + x.value, 0);
    const donut = r.rows.length >= 2 && r.rows.length <= 5 && w.unit !== 'percent';
    return (
      <ChartCard
        w={w}
        table={
          <DataRows
            rows={r.rows.map((x) => [
              x.label,
              formatValue(x.value, w.unit),
              total ? `${Math.round((x.value * 1000) / total) / 10} %` : '—',
            ])}
          />
        }
      >
        {r.rows.length === 0 ? (
          <Empty />
        ) : donut ? (
          <Donut rows={r.rows} unit={w.unit} centerLabel="au total" />
        ) : (
          <BarList rows={r.rows.slice(0, 10)} unit={w.unit} color={color} />
        )}
      </ChartCard>
    );
  }
  const r = w.result as Series;
  const empty = r.points.length === 0 || r.points.every((p) => p.value === 0);
  return (
    <ChartCard
      w={w}
      table={<DataRows rows={r.points.map((p) => [p.label, formatValue(p.value, w.unit)])} />}
    >
      {empty ? (
        <Empty />
      ) : (
        <SeriesChart points={r.points} unit={w.unit} chart={w.chart} color={color} />
      )}
    </ChartCard>
  );
}

/** Rubrique d'un domaine ; sur téléphone elle se déplie au toucher, sur grand écran elle est toujours ouverte. */
function DomainSection({
  module,
  widgets,
  open,
  onToggle,
}: {
  module: string;
  widgets: DashboardWidgetDto[];
  open: boolean;
  onToggle: () => void;
}) {
  const d = domain(module);
  const Icon = d.icon;
  const metrics = widgets.filter((w) => w.result.kind === 'metric');
  const charts = widgets.filter((w) => w.result.kind === 'breakdown' || w.result.kind === 'series');
  const blocks = widgets.filter((w) => w.result.kind === 'table' || w.result.kind === 'list');
  return (
    <section id={`domaine-${module}`} className="scroll-mt-24 space-y-4">
      <div className="relative flex items-center gap-3 max-sm:rounded-xl max-sm:border max-sm:border-line max-sm:bg-white max-sm:p-3 max-sm:shadow-card">
        <span className="grid size-10 place-items-center rounded-xl" style={{ background: d.soft }}>
          <Icon className="size-5" style={{ color: d.color }} aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-navy">{d.title}</h2>
          <p className="text-xs text-muted">
            {widgets.length} indicateur{widgets.length > 1 ? 's' : ''}
          </p>
        </div>
        <span className="ml-2 h-px flex-1 bg-line max-sm:invisible" aria-hidden />
        <ChevronDown
          className={cn('size-5 text-muted transition-transform sm:hidden', open && 'rotate-180')}
          aria-hidden
        />
        <button
          type="button"
          className="absolute inset-0 rounded-xl sm:hidden"
          aria-expanded={open}
          aria-label={`${open ? 'Replier' : 'Déplier'} : ${d.title}`}
          onClick={onToggle}
        />
      </div>
      <div className={cn('space-y-4', !open && 'max-sm:hidden')}>
        {metrics.length > 0 && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {metrics.map((w) => (
              <KpiTile key={w.code} w={w} />
            ))}
          </div>
        )}
        {charts.length > 0 && (
          <div className="grid gap-4 lg:grid-cols-2 lg:[&>*:last-child:nth-child(odd)]:col-span-2">
            {charts.map((w) => (
              <AnalysisChart key={w.code} w={w} />
            ))}
          </div>
        )}
        {blocks.map((w) => (
          <IndicatorBlock key={w.code} value={w} />
        ))}
      </div>
    </section>
  );
}

/**
 * Vue d'analyse du tableau de bord : tous les indicateurs que le rôle peut voir, calculés en base, avec une
 * synthèse en tête puis une section par domaine (chiffres, graphiques, tableaux).
 */
export function AnalysisView({ data }: { data: DashboardDto }) {
  const byCode = new Map(data.widgets.map((w) => [w.code, w]));
  const headlines = HEADLINES.flatMap(({ code, trend }) => {
    const w = byCode.get(code);
    return w && w.result.kind === 'metric'
      ? [{ w, trend: trend ? byCode.get(trend) : undefined }]
      : [];
  }).slice(0, 4);

  const byModule = new Map<string, DashboardWidgetDto[]>();
  for (const w of data.widgets) byModule.set(w.module, [...(byModule.get(w.module) ?? []), w]);
  const groups = [...byModule].map(([module, widgets]) => ({ module, widgets }));
  // Téléphone : seule la première rubrique est dépliée, le tableau de bord reste court.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-4 sm:space-y-10">
      {headlines.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {headlines.map(({ w, trend }) => (
            <HeadlineCard key={w.code} w={w} trend={trend} />
          ))}
        </div>
      )}

      {groups.length > 1 && (
        <nav
          aria-label="Domaines"
          className="sticky top-14 z-10 -mx-1 hidden gap-2 overflow-x-auto rounded-xl bg-surface/90 px-1 py-2 backdrop-blur sm:flex lg:top-16"
        >
          {groups.map(({ module }) => {
            const d = domain(module);
            const Icon = d.icon;
            return (
              <a
                key={module}
                href={`#domaine-${module}`}
                className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-navy shadow-card transition hover:border-primary/40"
              >
                <Icon className="size-4" style={{ color: d.color }} aria-hidden />
                {d.title}
              </a>
            );
          })}
        </nav>
      )}

      {groups.map((g, i) => {
        const open = toggled[g.module] ?? i === 0;
        return (
          <DomainSection
            key={g.module}
            module={g.module}
            widgets={g.widgets}
            open={open}
            onToggle={() => setToggled((t) => ({ ...t, [g.module]: !open }))}
          />
        );
      })}
    </div>
  );
}
