'use client';

import type { FinanceReportDto } from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { AlarmClock, FileDown, FileSpreadsheet, Percent, Undo2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { KpiCard } from '@/components/ui/kpi-card';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import type { ApiError } from '@/lib/api-client';
import { downloadFile, openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { frDay } from './shared';

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

/** Libellé court d'une période de la série (jour, mois ou année). */
function periodLabel(period: string, granularity: FinanceReportDto['granularity']) {
  if (granularity === 'year') return period.slice(0, 4);
  if (granularity === 'month') {
    return `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(2, 4)}`;
  }
  return `${period.slice(8, 10)}/${period.slice(5, 7)}`;
}

/** Tableaux financiers : encaissements, recouvrement, impayés, répartition par mode et par filière. */
export function FinanceReports() {
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(now));
  const [granularity, setGranularity] = useState<'day' | 'month' | 'year'>('day');
  const [busy, setBusy] = useState<'xlsx' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState<ApiError | null>(null);
  const query = new URLSearchParams({ from, to, granularity }).toString();
  const { data, error, loading, reload } = useApi<FinanceReportDto>(
    `/finance/reports/summary?${query}`,
  );

  async function exportAs(kind: 'xlsx' | 'pdf') {
    setBusy(kind);
    setExportError(null);
    const result =
      kind === 'xlsx'
        ? await downloadFile(`/finance/reports/summary/export?${query}`)
        : await openPdf(`/finance/reports/summary.pdf?${query}`);
    setBusy(null);
    if (!result.ok) setExportError(result.error);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="filter-row flex flex-wrap items-end gap-3">
          <Field
            label="Du"
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
          />
          <Field
            label="Au"
            type="date"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
          />
          <SelectField
            label="Regrouper par"
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as typeof granularity)}
          >
            <option value="day">Jour</option>
            <option value="month">Mois</option>
            <option value="year">Année</option>
          </SelectField>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            loading={busy === 'xlsx'}
            onClick={() => void exportAs('xlsx')}
          >
            <FileSpreadsheet className="size-4" />
            Excel
          </Button>
          <Button variant="secondary" loading={busy === 'pdf'} onClick={() => void exportAs('pdf')}>
            <FileDown className="size-4" />
            PDF
          </Button>
        </div>
      </div>
      {exportError && <Alert tone="error">{exportError.message}</Alert>}

      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data ? (
        <Report data={data} />
      ) : null}
    </div>
  );
}

function Report({ data }: { data: FinanceReportDto }) {
  const max = Math.max(1, ...data.series.map((s) => s.amount));
  const methodTotal = data.byMethod.reduce((s, m) => s + m.amount, 0);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Encaissé sur la période"
          value={<MoneyDisplay amount={data.collected} />}
          hint={data.refunded ? `après ${formatFcfa(data.refunded)} remboursés` : undefined}
          icon={<Wallet className="size-5" />}
          tone="success"
        />
        <KpiCard
          label="Taux de recouvrement"
          value={
            data.recoveryRate === null ? '—' : `${data.recoveryRate.toLocaleString('fr-SN')} %`
          }
          hint={`sur ${formatFcfa(data.invoiced - data.credited)} facturés nets`}
          icon={<Percent className="size-5" />}
          tone="primary"
        />
        <KpiCard
          label="Reste dû"
          value={<MoneyDisplay amount={data.outstanding} />}
          icon={<Undo2 className="size-5" />}
          tone="navy"
        />
        <KpiCard
          label="Dont échu"
          value={<MoneyDisplay amount={data.overdue} />}
          href="/finances/impayes"
          icon={<AlarmClock className="size-5" />}
          tone="warning"
        />
      </div>

      <Card
        title="Encaissements"
        description={`Paiements valides reçus du ${frDay(data.from)} au ${frDay(data.to)}.`}
      >
        {data.series.length === 0 ? (
          <p className="text-sm text-muted">Aucun encaissement sur la période.</p>
        ) : (
          <div className="relative overflow-x-auto">
            <div
              className="flex h-56 min-w-full items-end gap-1.5 border-b border-line pt-6"
              role="img"
              aria-label="Montants encaissés par période"
            >
              {data.series.map((s) => (
                <div
                  key={s.period}
                  className="group relative flex h-full min-w-6 flex-1 flex-col items-center justify-end"
                >
                  <span className="pointer-events-none absolute -top-1 z-10 hidden -translate-y-full whitespace-nowrap rounded-md bg-navy px-2 py-1 text-xs text-white group-hover:block">
                    {formatFcfa(s.amount)} · {s.count} paiement(s)
                  </span>
                  <div
                    className="w-full max-w-12 rounded-t bg-primary transition-colors group-hover:bg-navy"
                    style={{ height: `${Math.max(2, (s.amount / max) * 100)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="flex min-w-full gap-1.5 pt-1.5">
              {data.series.map((s) => (
                <span
                  key={s.period}
                  className="min-w-6 flex-1 truncate text-center text-[11px] text-muted"
                >
                  {periodLabel(s.period, data.granularity)}
                </span>
              ))}
            </div>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Par mode de paiement">
          {data.byMethod.length === 0 ? (
            <p className="text-sm text-muted">Aucun paiement.</p>
          ) : (
            <ul className="space-y-3">
              {data.byMethod.map((m) => (
                <li key={m.methodLabel} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-navy">
                      {m.methodLabel} <span className="text-muted">· {m.count}</span>
                    </span>
                    <MoneyDisplay amount={m.amount} />
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${methodTotal ? (m.amount / methodTotal) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Facturation de la période">
          <dl className="space-y-2 text-sm">
            <Line label="Facturé" amount={data.invoiced} />
            <Line label="Avoirs et remises" amount={data.credited} />
            <Line label="Remboursements versés" amount={data.refunded} />
            <Line label="Reste dû" amount={data.outstanding} strong />
            <Line label="Dont échu" amount={data.overdue} />
          </dl>
        </Card>
      </div>

      <Card title="Par filière">
        {data.byProgram.length === 0 ? (
          <p className="text-sm text-muted">Aucune facture sur la période.</p>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Filière</Th>
                <Th align="right">Facturé net</Th>
                <Th align="right">Réglé</Th>
                <Th align="right">Reste dû</Th>
                <Th align="right">Recouvrement</Th>
              </Tr>
            </THead>
            <tbody>
              {data.byProgram.map((p) => (
                <Tr key={p.programId ?? 'none'}>
                  <Td className="text-navy">{p.programName}</Td>
                  <Td align="right">
                    <MoneyDisplay amount={p.invoiced} />
                  </Td>
                  <Td align="right">
                    <MoneyDisplay amount={p.paid} />
                  </Td>
                  <Td align="right">
                    <MoneyDisplay amount={p.outstanding} />
                  </Td>
                  <Td align="right">
                    {p.invoiced > 0 ? `${Math.round((p.paid / p.invoiced) * 1000) / 10} %` : '—'}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

function Line({
  label,
  amount,
  strong = false,
}: {
  label: string;
  amount: number;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={strong ? 'font-semibold text-navy' : 'text-navy'}>
        <MoneyDisplay amount={amount} />
      </dd>
    </div>
  );
}
