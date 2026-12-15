'use client';

import type { CursusAttestationsDto, CursusDocumentKind } from '@educore/validation';
import { Award, FileDown, GraduationCap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RedoDocumentsButton } from '@/components/deliberations/redo-documents';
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

/** Documents émis par requête : chaque lot reste court (≈ 15 s pour 25). */
const BATCH = 25;

const fr = (n: number | null) => (n === null ? '—' : n.toFixed(2).replace('.', ','));

const WORDING = {
  attestation: {
    path: 'attestations',
    title: 'Attestations de réussite de la promotion',
    item: 'l’attestation',
    done: 'attestation(s) émise(s)',
    empty: 'Aucune attestation de réussite à délivrer pour cette délibération.',
    number: 'N° d’attestation',
    registry:
      'Chaque attestation est enregistrée au registre des documents, avec son QR de vérification.',
  },
  diploma: {
    path: 'diplomas',
    title: 'Diplômes de la promotion',
    item: 'le diplôme',
    done: 'diplôme(s) émis',
    empty: 'Aucun diplôme à délivrer pour cette délibération.',
    number: 'N° de diplôme',
    registry:
      'Chaque diplôme (A4 paysage) est enregistré au registre des documents, avec son QR de vérification.',
  },
} as const;

/**
 * Documents de fin de cursus de la délibération annuelle validée : attestations de réussite et, au dernier niveau de
 * la formation, diplômes.
 */
export function CursusAttestations({ deliberationId }: { deliberationId: string }) {
  const [finalLevel, setFinalLevel] = useState(false);
  return (
    <>
      <CursusDocuments
        deliberationId={deliberationId}
        kind="attestation"
        onLoaded={(d) => setFinalLevel(d.finalLevel)}
      />
      {finalLevel && <CursusDocuments deliberationId={deliberationId} kind="diploma" />}
    </>
  );
}

/**
 * Attestations ou diplômes de la promotion : admis classés par moyenne de cursus, choix des étudiants, numéros
 * « préfixe + rang » au format de l'établissement ou numérotation des documents.
 */
export function CursusDocuments({
  deliberationId,
  kind,
  onLoaded,
}: {
  deliberationId: string;
  kind: CursusDocumentKind;
  onLoaded?: (data: CursusAttestationsDto) => void;
}) {
  const toast = useToast();
  const w = WORDING[kind];
  const { data, error, loading, reload } = useApi<CursusAttestationsDto>(
    `/deliberations/${deliberationId}/${w.path}`,
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [byRank, setByRank] = useState(true);
  const [prefix, setPrefix] = useState('');
  const [busy, setBusy] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    onLoaded?.(data);
    setPrefix((p) => p || data.suggestedPrefix);
    setSelected((s) => (s.size > 0 ? s : new Set(data.rows.map((r) => r.resultId))));
  }, [data, onLoaded]);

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

  /** Émission par lots (une requête courte chacun, un PDF par lot). */
  async function issue() {
    setBusy(true);
    setIssueError(null);
    const ids = rows.filter((r) => selected.has(r.resultId)).map((r) => r.resultId);
    let done = 0;
    for (let i = 0; i < ids.length; i += BATCH) {
      setProgress(`${done} sur ${ids.length}`);
      const result = await downloadFile(`/deliberations/${deliberationId}/${w.path}`, {
        method: 'POST',
        body: { resultIds: ids.slice(i, i + BATCH), prefix: byRank ? prefix.trim() || null : null },
      });
      if (!result.ok) {
        setIssueError(
          done > 0
            ? `${done} document(s) émis, puis arrêt : ${result.error.message}`
            : result.error.message,
        );
        break;
      }
      done += ids.slice(i, i + BATCH).length;
    }
    setBusy(false);
    setProgress(null);
    if (done > 0) {
      toast.success(`${done} ${w.done}, ${Math.ceil(done / BATCH)} PDF téléchargé(s).`);
    }
    reload();
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-navy">{w.title}</h3>
          <p className="text-sm text-muted">
            Admis de la délibération, classés par moyenne de cursus (moyenne des{' '}
            {data.expectedPeriods} semestres de {data.programName}). Cochez les étudiants dont{' '}
            {w.item} est à imprimer ; un document déjà émis garde son numéro.
          </p>
        </div>
        {rows.some((r) => r.number) && (
          <RedoDocumentsButton kind={kind} deliberationIds={[deliberationId]} onDone={reload} />
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={
            kind === 'diploma' ? <GraduationCap className="size-5" /> : <Award className="size-5" />
          }
          title="Aucun admis"
        >
          {w.empty}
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
                <Th>{w.number}</Th>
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
                    ) : r.previousNumber ? (
                      <span className="text-muted italic">{r.previousNumber} (à refaire)</span>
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
              {progress ? `Émission… ${progress}` : `Émettre et télécharger (${selected.size})`}
            </Button>
            <span className="text-sm text-muted">
              {w.registry} Par lots de {BATCH} : un PDF par lot.
            </span>
          </div>
        </>
      )}
    </Card>
  );
}
