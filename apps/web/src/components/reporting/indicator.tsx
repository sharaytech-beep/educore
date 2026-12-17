'use client';

import {
  REPORT_FILTER_LABELS,
  type IndicatorResult,
  type IndicatorValueDto,
} from '@educore/validation';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Info, Table2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { DateDisplay } from '@/components/ui/display';
import { cn } from '@/lib/utils';
import { BarList, Donut, SeriesChart } from './charts';
import { delta, formatValue } from './format';

const EMPTY = 'Aucune donnée pour cette sélection.';

function Shell({
  value,
  children,
  actions,
  className,
}: {
  value: IndicatorValueDto;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col rounded-xl border border-line bg-white p-4 shadow-card sm:p-5',
        className,
      )}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-navy">
            {value.href ? (
              <Link href={value.href} className="hover:text-primary hover:underline">
                {value.label}
              </Link>
            ) : (
              value.label
            )}
          </h3>
          <p className="mt-0.5 text-xs text-muted">{value.description}</p>
        </div>
        {actions}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
      <IgnoredFilters value={value} />
    </section>
  );
}

function IgnoredFilters({ value }: { value: IndicatorValueDto }) {
  if (value.ignoredFilters.length === 0) return null;
  return (
    <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
      <Info className="size-3.5 shrink-0" aria-hidden />
      Sans effet ici : {value.ignoredFilters.map((k) => REPORT_FILTER_LABELS[k]).join(', ')}.
    </p>
  );
}

/** Indicateur chiffré : valeur, détail, et écart avec l'année précédente. */
export function MetricTile({ value }: { value: IndicatorValueDto }) {
  const r = value.result as Extract<IndicatorResult, { kind: 'metric' }>;
  const d = value.previous ? delta(r.value, value.previous.value, value.unit) : null;
  const body = (
    <>
      <p className="text-sm text-muted">{value.label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-navy">
        {formatValue(r.value, value.unit)}
      </p>
      {r.hint && <p className="mt-1 truncate text-xs text-muted">{r.hint}</p>}
      {value.previous && (
        <p className="mt-2 flex items-center gap-1 text-xs text-muted">
          {d && (
            <span className="inline-flex items-center gap-0.5 rounded bg-surface px-1.5 py-0.5 font-medium text-navy">
              {d.direction === 'up' ? (
                <ArrowUpRight className="size-3.5" aria-hidden />
              ) : d.direction === 'down' ? (
                <ArrowDownRight className="size-3.5" aria-hidden />
              ) : (
                <ArrowRight className="size-3.5" aria-hidden />
              )}
              {d.label}
            </span>
          )}
          <span className="truncate">
            {formatValue(value.previous.value, value.unit)} en {value.previous.yearName}
          </span>
        </p>
      )}
      <IgnoredFilters value={value} />
    </>
  );
  const classes = 'block rounded-xl border border-line bg-white p-5 shadow-card';
  return value.href ? (
    <Link
      href={value.href}
      className={cn(classes, 'transition hover:border-primary/40 hover:shadow-pop')}
      title={value.description}
    >
      {body}
    </Link>
  ) : (
    <div className={classes} title={value.description}>
      {body}
    </div>
  );
}

function DataToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={shown}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
        shown
          ? 'border-primary bg-primary-light text-primary'
          : 'border-line text-muted hover:text-navy',
      )}
    >
      <Table2 className="size-3.5" aria-hidden />
      Données
    </button>
  );
}

function SimpleTable({
  head,
  rows,
}: {
  head: string[];
  rows: Array<Array<{ text: string; numeric?: boolean }>>;
}) {
  return (
    <div className="relative -mx-1 overflow-x-auto">
      <table className="w-full min-w-max text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            {head.map((h, i) => (
              <th key={i} className={cn('px-2 py-2 font-medium', i > 0 && 'text-right')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td
                  key={j}
                  className={cn(
                    'px-2 py-2 text-navy',
                    c.numeric && 'text-right tabular-nums',
                    j === 0 && 'font-medium',
                  )}
                >
                  {c.text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Breakdown({ value }: { value: IndicatorValueDto }) {
  const r = value.result as Extract<IndicatorResult, { kind: 'breakdown' }>;
  const [table, setTable] = useState(false);
  const total = r.rows.reduce((s, x) => s + x.value, 0);
  const donut = value.chart === 'donut' && r.rows.length <= 6;
  return (
    <Shell
      value={value}
      actions={r.rows.length > 0 && <DataToggle shown={table} onToggle={() => setTable(!table)} />}
    >
      {r.rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{EMPTY}</p>
      ) : table ? (
        <SimpleTable
          head={['', 'Valeur', 'Part']}
          rows={r.rows.map((x) => [
            { text: x.label },
            { text: formatValue(x.value, value.unit), numeric: true },
            {
              text: total ? `${Math.round((x.value * 1000) / total) / 10} %` : '—',
              numeric: true,
            },
          ])}
        />
      ) : donut ? (
        <Donut rows={r.rows} unit={value.unit} />
      ) : (
        <BarList rows={r.rows} unit={value.unit} />
      )}
    </Shell>
  );
}

function Series({ value }: { value: IndicatorValueDto }) {
  const r = value.result as Extract<IndicatorResult, { kind: 'series' }>;
  const [table, setTable] = useState(false);
  const empty = r.points.length === 0 || r.points.every((p) => p.value === 0);
  return (
    <Shell
      value={value}
      actions={!empty && <DataToggle shown={table} onToggle={() => setTable(!table)} />}
    >
      {empty ? (
        <p className="py-6 text-center text-sm text-muted">{EMPTY}</p>
      ) : table ? (
        <SimpleTable
          head={['Mois', 'Valeur']}
          rows={r.points.map((p) => [
            { text: p.label },
            { text: formatValue(p.value, value.unit), numeric: true },
          ])}
        />
      ) : (
        <SeriesChart points={r.points} unit={value.unit} chart={value.chart} />
      )}
    </Shell>
  );
}

function TableBlock({ value }: { value: IndicatorValueDto }) {
  const r = value.result as Extract<IndicatorResult, { kind: 'table' }>;
  return (
    <Shell value={value}>
      {r.rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{EMPTY}</p>
      ) : (
        <SimpleTable
          head={r.columns.map((c) => c.label)}
          rows={r.rows.map((row) =>
            r.columns.map((c) => {
              const v = row[c.key];
              return c.unit === 'text' || typeof v === 'string'
                ? { text: String(v ?? '') }
                : { text: formatValue(v ?? null, c.unit ?? value.unit), numeric: true };
            }),
          )}
        />
      )}
    </Shell>
  );
}

function ListBlock({ value }: { value: IndicatorValueDto }) {
  const r = value.result as Extract<IndicatorResult, { kind: 'list' }>;
  return (
    <Shell
      value={value}
      actions={
        value.href && (
          <Link
            href={value.href}
            className="shrink-0 text-sm font-medium text-primary hover:underline"
          >
            Tout voir
          </Link>
        )
      }
    >
      {r.items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Rien pour le moment.</p>
      ) : (
        <ul className="divide-y divide-line">
          {r.items.map((item) => {
            const body = (
              <>
                <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-navy">{item.title}</span>
                  {item.subtitle && (
                    <span className="block truncate text-xs text-muted">{item.subtitle}</span>
                  )}
                </span>
                {item.amount !== undefined && item.amount !== null && (
                  <span className="shrink-0 font-medium tabular-nums text-navy">
                    {formatValue(item.amount, 'fcfa')}
                  </span>
                )}
                {item.at && (
                  <span className="shrink-0 text-xs text-muted">
                    <DateDisplay value={item.at} withTime={item.at.length > 10} />
                  </span>
                )}
              </>
            );
            return (
              <li key={item.id}>
                {item.href ? (
                  <Link
                    href={item.href}
                    className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm hover:bg-surface"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 py-2.5 text-sm">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Shell>
  );
}

/** Affichage d'un indicateur selon sa nature. */
export function IndicatorBlock({ value }: { value: IndicatorValueDto }) {
  switch (value.result.kind) {
    case 'metric':
      return <MetricTile value={value} />;
    case 'breakdown':
      return <Breakdown value={value} />;
    case 'series':
      return <Series value={value} />;
    case 'table':
      return <TableBlock value={value} />;
    case 'list':
      return <ListBlock value={value} />;
  }
}
