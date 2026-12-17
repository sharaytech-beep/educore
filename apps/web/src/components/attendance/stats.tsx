'use client';

import type { AttendanceStatsRow, ClassDto, PaginatedResult } from '@educore/validation';
import { BarChart3, FileDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';

const GROUPS = [
  ['class', 'Par classe'],
  ['subject', 'Par matière'],
  ['student', 'Par étudiant'],
] as const;

/** Statistiques de présence (séances appelées) par classe, matière ou étudiant, avec export Excel. */
export function AttendanceStats() {
  const toast = useToast();
  const canFilter = useCan('academics.structure.read');
  const [groupBy, setGroupBy] = useState<(typeof GROUPS)[number][0]>('class');
  const [classId, setClassId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [exporting, setExporting] = useState(false);
  const classes =
    useApi<PaginatedResult<ClassDto>>(canFilter ? '/classes?pageSize=100&sort=name' : null).data
      ?.data ?? [];
  const query = useMemo(() => {
    const q = new URLSearchParams({ groupBy });
    if (classId) q.set('classId', classId);
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    return q.toString();
  }, [groupBy, classId, from, to]);
  const { data, error, loading, reload } = useApi<AttendanceStatsRow[]>(
    `/attendance/stats?${query}`,
  );

  async function exportXlsx() {
    setExporting(true);
    const result = await downloadFile(`/attendance/stats/export?${query}`);
    setExporting(false);
    if (!result.ok) toast.error(result.error.message);
  }

  const header = GROUPS.find((g) => g[0] === groupBy)![1].replace('Par ', '');

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="filter-row flex flex-wrap items-end gap-3">
          <div className="w-40">
            <SelectField
              label="Regrouper"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}
            >
              {GROUPS.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </SelectField>
          </div>
          {canFilter && (
            <div className="w-44">
              <SelectField
                label="Classe"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">Toutes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
            </div>
          )}
          <div className="w-40">
            <Field label="Du" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="w-40">
            <Field label="Au" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <Button variant="secondary" loading={exporting} onClick={() => void exportXlsx()}>
          <FileDown className="size-4" />
          Excel
        </Button>
      </div>
      {error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : !data || data.length === 0 ? (
        <EmptyState icon={<BarChart3 className="size-5" />} title="Aucun appel sur la période">
          Les statistiques se remplissent à mesure que les appels sont faits.
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-muted">
              <tr>
                <th className="px-4 py-2 font-medium first-letter:uppercase">{header}</th>
                <th className="px-4 py-2 text-right font-medium">Lignes</th>
                <th className="px-4 py-2 text-right font-medium">Présents</th>
                <th className="px-4 py-2 text-right font-medium">Absents</th>
                <th className="px-4 py-2 text-right font-medium">Retards</th>
                <th className="px-4 py-2 text-right font-medium">Excusés</th>
                <th className="px-4 py-2 font-medium">Taux d’absence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((r) => (
                <tr key={r.key}>
                  <td className="px-4 py-2 font-medium text-navy">{r.label}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.sessions}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.present}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-danger">{r.absent}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.late}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.excused}</td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={r.absenceRate >= 20 ? 'h-full bg-danger' : 'h-full bg-warning'}
                          style={{ width: `${Math.min(100, r.absenceRate)}%` }}
                        />
                      </div>
                      <span className="tabular-nums">{r.absenceRate} %</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
