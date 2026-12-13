'use client';

import {
  ALUMNI_SITUATIONS,
  ALUMNI_SITUATION_LABELS,
  type AlumniStatsDto,
  type AlumniStatsRowDto,
} from '@educore/validation';
import { BarChart3, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';

function Rate({ row }: { row: AlumniStatsRowDto }) {
  if (row.masked || row.insertionRate === null) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted">
        <EyeOff className="size-3.5 shrink-0" aria-hidden /> masqué
      </span>
    );
  }
  return (
    <div className="flex min-w-36 items-center gap-2">
      <div className="h-2 flex-1 rounded-full bg-surface" aria-hidden>
        <div className="h-2 rounded-full bg-primary" style={{ width: `${row.insertionRate}%` }} />
      </div>
      <span className="w-10 text-right font-medium tabular-nums text-navy">
        {row.insertionRate} %
      </span>
    </div>
  );
}

function Line({ row, total = false }: { row: AlumniStatsRowDto; total?: boolean }) {
  return (
    <Tr className={total ? 'font-semibold' : undefined}>
      <Td>
        <span className="block min-w-48 text-navy">{row.programName}</span>
        {!total && <span className="block text-xs text-muted">Promotion {row.graduationYear}</span>}
      </Td>
      <Td align="right">{row.graduates}</Td>
      <Td align="right">{row.respondents}</Td>
      {ALUMNI_SITUATIONS.map((s) => (
        <Td key={s} align="right">
          {row.masked ? <span className="text-muted">—</span> : (row.situations?.[s] ?? 0)}
        </Td>
      ))}
      <Td>
        <Rate row={row} />
      </Td>
    </Tr>
  );
}

/**
 * Insertion des diplômés : totaux par formation et promotion, à partir des profils remplis volontairement. Une
 * ligne de moins de {minResponses} réponses est masquée pour qu'on ne puisse reconnaître personne.
 */
export function AlumniStats() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<AlumniStatsDto>('/alumni/stats');
  const [exporting, setExporting] = useState(false);
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  return (
    <Card
      title="Insertion professionnelle"
      description={`Situations déclarées par les anciens qui ont rempli leur profil. Sous ${data.minResponses} réponses, le détail est masqué.`}
      actions={
        <Button
          variant="secondary"
          loading={exporting}
          onClick={async () => {
            setExporting(true);
            const res = await downloadFile('/alumni/stats/export');
            setExporting(false);
            if (!res.ok) toast.error(res.error.message);
          }}
        >
          Exporter (Excel)
        </Button>
      }
    >
      {data.rows.length === 0 ? (
        <EmptyState title="Pas encore de diplômés" icon={<BarChart3 className="size-5" />}>
          Les statistiques apparaîtront une fois les diplômés enregistrés.
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Formation</Th>
              <Th align="right">Diplômés</Th>
              <Th align="right">Réponses</Th>
              {ALUMNI_SITUATIONS.map((s) => (
                <Th key={s} align="right">
                  {ALUMNI_SITUATION_LABELS[s]}
                </Th>
              ))}
              <Th>Taux d’insertion</Th>
            </Tr>
          </THead>
          <tbody>
            {data.rows.map((r) => (
              <Line key={`${r.programId ?? r.programName}-${r.graduationYear}`} row={r} />
            ))}
            <Line row={data.totals} total />
          </tbody>
        </Table>
      )}
      <p className="mt-3 text-xs text-muted">
        Taux d’insertion : part des répondants en poste ou à leur compte.
      </p>
    </Card>
  );
}
