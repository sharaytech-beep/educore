'use client';

import type { IndicatorChart, IndicatorUnit } from '@educore/validation';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { compactValue, formatValue } from './format';

/** Teinte unique des séries et des répartitions (bleu principal de la charte). */
const SERIES = 'var(--color-primary)';
/**
 * Couleurs catégorielles, dans un ordre fixe (palette validée daltonisme, référence du guide de visualisation) :
 * réservées aux anneaux, toujours accompagnés d'une légende chiffrée.
 */
export const CATEGORICAL = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
  '#ec4647',
];
const GRID = '#E2E8F0';
const AXIS = { fontSize: 12, fill: '#64748B' };

function TooltipBox({ label, value, unit }: { label: string; value: number; unit: IndicatorUnit }) {
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-pop">
      <p className="text-muted">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums text-navy">{formatValue(value, unit)}</p>
    </div>
  );
}

type Payload = ReadonlyArray<{ payload?: { label?: string; value?: number } }>;

function tooltip(unit: IndicatorUnit) {
  function Content({ active, payload }: { active?: boolean; payload?: Payload }) {
    const point = payload?.[0]?.payload;
    if (!active || !point || point.value === undefined) return null;
    return <TooltipBox label={point.label ?? ''} value={point.value} unit={unit} />;
  }
  return Content;
}

/** Répartition : barres horizontales d'une seule teinte, valeur au bout de chaque barre. */
export function BarList({
  rows,
  unit,
}: {
  rows: Array<{ key: string; label: string; value: number }>;
  unit: IndicatorUnit;
}) {
  const height = Math.max(rows.length * 34 + 8, 80);
  const labelWidth = Math.min(
    170,
    Math.max(60, Math.max(...rows.map((r) => r.label.length)) * 7 + 8),
  );
  return (
    <div style={{ height }} role="img" aria-label="Graphique en barres">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 0, right: 72, bottom: 0, left: 0 }}
          barCategoryGap={8}
        >
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis
            type="category"
            dataKey="label"
            width={labelWidth}
            tick={{ ...AXIS, fill: 'var(--color-navy)' }}
            tickLine={false}
            axisLine={false}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: 'var(--color-primary-light)' }}
            content={tooltip(unit)}
            isAnimationActive={false}
          />
          <Bar dataKey="value" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={22}>
            <LabelList
              dataKey="value"
              position="right"
              formatter={(v: unknown) => formatValue(Number(v), unit)}
              style={{ fontSize: 12, fill: 'var(--color-navy)', fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Anneau d'une répartition courte (≤ 6 parts), légende avec valeurs et parts : l'identité n'est jamais la seule couleur. */
export function Donut({
  rows,
  unit,
  stacked = false,
}: {
  rows: Array<{ key: string; label: string; value: number }>;
  unit: IndicatorUnit;
  /** Légende sous l'anneau (colonne étroite) plutôt qu'à côté. */
  stacked?: boolean;
}) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <div className={`flex flex-col items-center gap-4 ${stacked ? '' : 'sm:flex-row'}`}>
      <div className="size-40 shrink-0" role="img" aria-label="Graphique en anneau">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="100%"
              stroke="#fff"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {rows.map((r, i) => (
                <Cell key={r.key} fill={CATEGORICAL[i % CATEGORICAL.length]} />
              ))}
            </Pie>
            <Tooltip content={tooltip(unit)} isAnimationActive={false} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: CATEGORICAL[i % CATEGORICAL.length] }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-navy">{r.label}</span>
            <span className="font-medium tabular-nums text-navy">{formatValue(r.value, unit)}</span>
            <span className="w-12 text-right text-xs tabular-nums text-muted">
              {total ? `${Math.round((r.value * 1000) / total) / 10} %` : '—'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Évolution dans le temps : aire, courbe ou barres, axe unique, curseur et info-bulle au survol. */
export function SeriesChart({
  points,
  unit,
  chart,
}: {
  points: Array<{ period: string; label: string; value: number }>;
  unit: IndicatorUnit;
  chart: IndicatorChart | null;
}) {
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis
        dataKey="label"
        tick={AXIS}
        tickLine={false}
        axisLine={{ stroke: GRID }}
        interval="preserveStartEnd"
        minTickGap={12}
      />
      <YAxis
        tick={AXIS}
        tickLine={false}
        axisLine={false}
        width={56}
        allowDecimals={unit !== 'count'}
        domain={unit === 'percent' ? [0, 100] : [0, 'auto']}
        tickFormatter={(v: number) => compactValue(v, unit)}
      />
      <Tooltip
        content={tooltip(unit)}
        cursor={{ stroke: '#94A3B8', strokeDasharray: '3 3' }}
        isAnimationActive={false}
      />
    </>
  );
  const margin = { top: 8, right: 8, bottom: 0, left: 0 };
  return (
    <div className="h-56" role="img" aria-label="Graphique d’évolution">
      <ResponsiveContainer width="100%" height="100%">
        {chart === 'bar' ? (
          <BarChart data={points} margin={margin}>
            {axes}
            <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        ) : chart === 'line' ? (
          <LineChart data={points} margin={margin}>
            {axes}
            <Line
              dataKey="value"
              stroke={SERIES}
              strokeWidth={2}
              dot={{ r: 4, fill: SERIES, stroke: '#fff', strokeWidth: 2 }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        ) : (
          <AreaChart data={points} margin={margin}>
            {axes}
            <Area
              dataKey="value"
              stroke={SERIES}
              strokeWidth={2}
              fill={SERIES}
              fillOpacity={0.12}
              dot={false}
              activeDot={{ r: 5, fill: SERIES, stroke: '#fff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

/** Comparatif annuel d'un indicateur : une barre par année, de la plus ancienne à la plus récente. */
export function YearBars({
  years,
  values,
  unit,
}: {
  years: string[];
  values: Array<number | null>;
  unit: IndicatorUnit;
}) {
  const data = years.map((label, i) => ({ label, value: values[i] ?? 0 }));
  return (
    <div className="h-56" role="img" aria-label="Comparatif annuel">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={(v: number) => compactValue(v, unit)}
          />
          <Tooltip
            content={tooltip(unit)}
            cursor={{ fill: 'var(--color-primary-light)' }}
            isAnimationActive={false}
          />
          <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={48}>
            <LabelList
              dataKey="value"
              position="top"
              formatter={(v: unknown) => formatValue(Number(v), unit)}
              style={{ fontSize: 12, fill: 'var(--color-navy)', fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
