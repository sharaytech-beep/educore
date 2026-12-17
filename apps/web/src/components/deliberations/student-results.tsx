'use client';

import {
  DELIBERATION_DECISION_LABELS,
  DELIBERATION_SESSION_LABELS,
  type StudentResultDto,
} from '@educore/validation';
import { Award, FileDown } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DateDisplay } from '@/components/ui/display';
import { Card } from '@/components/ui/states';
import type { ApiError } from '@/lib/api-client';
import { openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';

const fr = (n: number | null) => (n === null ? '—' : n.toFixed(2).replace('.', ','));

/** Résultats de délibération d'un étudiant (publiés pour l'étudiant, validés pour la direction) et relevés. */
export function StudentResults({ studentId }: { studentId: string }) {
  const { data } = useApi<StudentResultDto[]>(`/students/${studentId}/results`);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  if (!data || data.length === 0) return null;

  async function open(key: string, path: string) {
    setBusy(key);
    setError(null);
    const result = await openPdf(path);
    setBusy(null);
    if (!result.ok) setError(result.error);
  }

  return (
    <Card className="space-y-3">
      <h3 className="flex items-center gap-2 font-semibold text-navy">
        <Award className="size-4" /> Résultats des délibérations
      </h3>
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase text-muted">
              <th className="py-2 pr-3 font-medium">Délibération</th>
              <th className="px-2 py-2 text-right font-medium">Moyenne</th>
              <th className="px-2 py-2 text-right font-medium">Crédits</th>
              <th className="px-2 py-2 text-right font-medium">Rang</th>
              <th className="px-2 py-2 font-medium">Décision</th>
              <th className="py-2 pl-2" />
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.resultId} className="border-b border-line last:border-0">
                <td className="py-2 pr-3">
                  <p className="font-medium text-navy">
                    {r.className} — {r.periodLabel}
                  </p>
                  <p className="text-xs text-muted">
                    {r.academicYearName} · {DELIBERATION_SESSION_LABELS[r.session]}
                    {r.publishedAt ? (
                      <>
                        {' · publié le '}
                        <DateDisplay value={r.publishedAt} />
                      </>
                    ) : (
                      ' · validé, non publié'
                    )}
                  </p>
                </td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums text-navy">
                  {fr(r.finalAverage)}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {r.creditsEarned}/{r.credits}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {r.rank ? `${r.rank}${r.headcount ? ` / ${r.headcount}` : ''}` : '—'}
                </td>
                <td className="px-2 py-2">
                  <Badge
                    tone={
                      r.decision === 'admitted'
                        ? 'success'
                        : r.decision === 'conditional'
                          ? 'info'
                          : 'warning'
                    }
                  >
                    {DELIBERATION_DECISION_LABELS[r.decision]}
                  </Badge>
                  {r.mention && <span className="ml-2 text-muted">{r.mention}</span>}
                </td>
                <td className="py-2 pl-2 text-right">
                  <div className="flex justify-end gap-1">
                    {r.canDownloadBulletin && (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busy === `b-${r.resultId}`}
                        onClick={() =>
                          void open(
                            `b-${r.resultId}`,
                            `/deliberation-results/${r.resultId}/documents/bulletin/file`,
                          )
                        }
                      >
                        <FileDown className="size-4" />
                        Relevé
                      </Button>
                    )}
                    {r.canDownloadAttestation && (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busy === `a-${r.resultId}`}
                        onClick={() =>
                          void open(
                            `a-${r.resultId}`,
                            `/deliberation-results/${r.resultId}/documents/attestation/file`,
                          )
                        }
                      >
                        Attestation
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <Alert tone="error">{error.message}</Alert>}
    </Card>
  );
}
