'use client';

import type { CursusAttestationsDto } from '@educore/validation';
import { Award, FileDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { LabeledSwitch } from '@/components/ui/switch';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';

const fr = (n: number | null) => (n === null ? '—' : n.toFixed(2).replace('.', ','));

/**
 * Attestations de réussite de la promotion (délibération annuelle validée) : admis classés par moyenne de cursus,
 * choix des étudiants, numéros « préfixe + rang » au format de l'établissement ou numérotation des documents.
 */
export function CursusAttestations({ deliberationId }: { deliberationId: string }) {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<CursusAttestationsDto>(
    `/deliberations/${deliberationId}/attestations`,
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [byRank, setByRank] = useState(true);
  const [prefix, setPrefix] = useState('');
  const [busy, setBusy] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setPrefix((p) => p || data.suggestedPrefix);
    setSelected((s) => (s.size > 0 ? s : new Set(data.rows.map((r) => r.resultId))));
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  const rows = data.rows;
  const all = rows.length > 0 && rows.every((r) => selected.has(r.resultId));
  const incomplete = rows.filter((r) => !r.complete).length;
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const proposed = (rank: number) =>
    byRank && prefix.trim() ? `${prefix.trim()}${String(rank).padStart(3, '0')}` : null;

  async function issue() {
    setBusy(true);
    setIssueError(null);
    const ids = rows.filter((r) => selected.has(r.resultId)).map((r) => r.resultId);
    const result = await downloadFile(`/deliberations/${deliberationId}/attestations`, {
      method: 'POST',
      body: { resultIds: ids, prefix: byRank ? prefix.trim() || null : null },
    });
    setBusy(false);
    if (!result.ok) return setIssueError(result.error.message);
    toast.success(`${ids.length} attestation(s) émise(s) et téléchargée(s).`);
    reload();
  }

  return (
    <Card className="space-y-4">
      <div>
        <h3 className="font-semibold text-navy">Attestations de réussite de la promotion</h3>
        <p className="text-sm text-muted">
          Admis de la délibération, classés par moyenne de cursus (moyenne des{' '}
          {data.expectedPeriods} semestres de {data.programName}). Cochez les étudiants dont
          l’attestation est à imprimer ; une attestation déjà émise garde son numéro.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<Award className="size-5" />} title="Aucun admis">
          Aucune attestation de réussite à délivrer pour cette délibération.
        </EmptyState>
      ) : (
        <>
          <div className="grid items-end gap-4 md:grid-cols-2">
            <LabeledSwitch
              checked={byRank}
              onChange={setByRank}
              label="Numéroter par rang avec un préfixe (format de l’établissement)"
            />
            {byRank ? (
              <Field
                label="Préfixe des numéros"
                value={prefix}
                maxLength={40}
                onChange={(e) => setPrefix(e.target.value)}
                hint={`Numéro = préfixe + rang sur 3 chiffres, ex. ${proposed(1) ?? '—'}.`}
              />
            ) : (
              <p className="pb-2 text-sm text-muted">
                Numéros attribués par la numérotation des documents de l’établissement.
              </p>
            )}
          </div>

          {incomplete > 0 && (
            <Alert tone="warning">
              {incomplete} étudiant(s) n’ont pas tous leurs semestres dans EDUCORE : leur moyenne et
              leur mention sont celles de l’année. Importez les années précédentes de la promotion
              pour obtenir la moyenne de cursus.
            </Alert>
          )}

          <Table>
            <THead>
              <Tr>
                <Th>
                  <input
                    type="checkbox"
                    aria-label="Tout sélectionner"
                    className="size-4 accent-primary"
                    checked={all}
                    onChange={() =>
                      setSelected(all ? new Set() : new Set(rows.map((r) => r.resultId)))
                    }
                  />
                </Th>
                <Th align="right">Rang</Th>
                <Th>Matricule</Th>
                <Th>Nom</Th>
                <Th>Prénom</Th>
                <Th align="right">Moyenne de cursus</Th>
                <Th>Mention</Th>
                <Th>Semestres</Th>
                <Th>N° d’attestation</Th>
              </Tr>
            </THead>
            <tbody>
              {rows.map((r) => (
                <Tr key={r.resultId}>
                  <Td>
                    <input
                      type="checkbox"
                      aria-label={`Choisir ${r.firstName} ${r.lastName}`}
                      className="size-4 accent-primary"
                      checked={selected.has(r.resultId)}
                      onChange={() => toggle(r.resultId)}
                    />
                  </Td>
                  <Td align="right">{r.rank}</Td>
                  <Td className="font-medium text-navy">{r.matricule}</Td>
                  <Td>{r.lastName}</Td>
                  <Td>{r.firstName}</Td>
                  <Td align="right">{fr(r.average)}</Td>
                  <Td>{r.mention ?? '—'}</Td>
                  <Td>
                    <Badge tone={r.complete ? 'success' : 'warning'}>
                      {r.periods} sur {data.expectedPeriods}
                    </Badge>
                  </Td>
                  <Td>
                    {r.number ? (
                      <span className="font-medium text-navy">{r.number}</span>
                    ) : (
                      <span className="text-muted italic">{proposed(r.rank) ?? 'à attribuer'}</span>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>

          {issueError && <Alert tone="error">{issueError}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              loading={busy}
              disabled={selected.size === 0 || (byRank && !prefix.trim())}
              icon={<FileDown className="size-4" />}
              onClick={() => void issue()}
            >
              Émettre et télécharger ({selected.size})
            </Button>
            <span className="text-sm text-muted">
              Chaque attestation est enregistrée au registre des documents, avec son QR de
              vérification.
            </span>
          </div>
        </>
      )}
    </Card>
  );
}
