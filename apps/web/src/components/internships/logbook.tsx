'use client';

import {
  COMPETENCY_LEVEL_LABELS,
  COMPETENCY_LEVELS,
  LOGBOOK_NOTE_MAX,
  type CompetencyLevel,
  type LogbookDto,
} from '@educore/validation';
import { Check, ClipboardCheck, Eye, Hand, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDate, Progress } from './common';

const LEVEL_TONES: Record<CompetencyLevel, 'neutral' | 'warning' | 'success'> = {
  not_acquired: 'neutral',
  in_progress: 'warning',
  acquired: 'success',
};

/**
 * Carnet de stage numérique (extension santé) : progression par compétence, actes déclarés par l'étudiant et
 * validés par son encadreur, niveau d'acquisition. Aucune donnée de patient : un avertissement le rappelle.
 */
export function Logbook({ internshipId }: { internshipId: string }) {
  const toast = useToast();
  const book = useApi<LogbookDto>(`/clinical/logbook/${internshipId}`);
  const [declaring, setDeclaring] = useState(false);
  const [refusing, setRefusing] = useState<string | null>(null);

  if (book.loading && !book.data) return <Loading />;
  if (book.error || !book.data)
    return (
      <LoadError message={book.error?.message ?? 'Carnet indisponible.'} onRetry={book.reload} />
    );
  const b = book.data;

  async function review(entryId: string, decision: 'validated' | 'rejected', comment?: string) {
    const r = await apiFetch(`/clinical/logbook/entries/${entryId}/review`, {
      body: { decision, comment },
    });
    if (!r.ok) return toast.error(r.error.message);
    toast.success(decision === 'validated' ? 'Acte validé.' : 'Acte refusé.');
    setRefusing(null);
    book.reload();
  }
  async function level(competencyId: string, value: CompetencyLevel) {
    const r = await apiFetch(`/clinical/logbook/${internshipId}/competencies`, {
      body: { competencyId, level: value },
    });
    if (!r.ok) return toast.error(r.error.message);
    toast.success('Niveau enregistré.');
    book.reload();
  }

  const pending = b.entries.filter((e) => e.status === 'declared');

  return (
    <Card
      title="Carnet de stage"
      description={b.framework ? `Référentiel : ${b.framework.name}` : undefined}
      actions={
        b.can.declare && b.framework ? (
          <Button icon={<ClipboardCheck className="size-4" />} onClick={() => setDeclaring(true)}>
            Déclarer un acte
          </Button>
        ) : undefined
      }
    >
      {!b.framework ? (
        <p className="text-sm text-muted">
          Aucun référentiel de compétences pour la formation de cet étudiant. La direction des
          études le crée dans Santé → Référentiels.
        </p>
      ) : (
        <div className="space-y-6">
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-navy">Avancement du carnet</span>
              <span className="font-semibold text-primary">{b.progress} %</span>
            </div>
            <Progress value={b.progress} className="mt-2 h-3" />
          </div>

          <ul className="space-y-4">
            {b.competencies.map((c) => (
              <li key={c.id} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-navy">
                      <span className="text-muted">{c.code}</span> · {c.name}
                    </p>
                    <Progress value={c.progress} className="mt-2" />
                  </div>
                  <div className="flex items-center gap-2">
                    {c.level && (
                      <Badge tone={LEVEL_TONES[c.level]}>{COMPETENCY_LEVEL_LABELS[c.level]}</Badge>
                    )}
                    {b.can.review && (
                      <select
                        aria-label={`Niveau d’acquisition : ${c.name}`}
                        value={c.level ?? ''}
                        onChange={(e) => void level(c.id, e.target.value as CompetencyLevel)}
                        className="h-9 rounded-lg border border-line bg-white px-2 text-sm"
                      >
                        <option value="" disabled>
                          Niveau…
                        </option>
                        {COMPETENCY_LEVELS.map((l) => (
                          <option key={l} value={l}>
                            {COMPETENCY_LEVEL_LABELS[l]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
                <ul className="mt-3 divide-y divide-line text-sm">
                  {c.acts.map((a) => (
                    <li
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span className="flex items-center gap-2 text-navy">
                        {a.mode === 'observe' ? (
                          <Eye className="size-4 text-muted" aria-label="À observer" />
                        ) : (
                          <Hand
                            className="size-4 text-muted"
                            aria-label="À réaliser sous supervision"
                          />
                        )}
                        {a.name}
                      </span>
                      <span className="text-muted">
                        <b className={a.validated >= a.targetCount ? 'text-success' : 'text-navy'}>
                          {a.validated}
                        </b>{' '}
                        / {a.targetCount} validé(s)
                        {a.pending > 0 && (
                          <span className="ml-2 text-warning">· {a.pending} en attente</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>

          <div>
            <p className="mb-2 text-sm font-medium text-navy">
              Actes déclarés{' '}
              {pending.length > 0 && (
                <span className="text-warning">({pending.length} à valider)</span>
              )}
            </p>
            {b.entries.length === 0 ? (
              <p className="text-sm text-muted">Aucun acte déclaré pour l’instant.</p>
            ) : (
              <ul className="space-y-2">
                {b.entries.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-navy">
                        {frDate(e.date)} · {e.actName} ·{' '}
                        {e.mode === 'observed' ? 'observé' : 'réalisé'} ×{e.count}
                      </p>
                      {e.note && <p className="text-xs text-muted">{e.note}</p>}
                      {e.reviewComment && (
                        <p className="text-xs text-danger">Encadreur : {e.reviewComment}</p>
                      )}
                    </div>
                    {e.status === 'declared' && b.can.review ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          icon={<Check className="size-4" />}
                          onClick={() => void review(e.id, 'validated')}
                        >
                          Valider
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<X className="size-4" />}
                          onClick={() => setRefusing(e.id)}
                        >
                          Refuser
                        </Button>
                      </div>
                    ) : (
                      <Badge
                        tone={
                          e.status === 'validated'
                            ? 'success'
                            : e.status === 'rejected'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {e.status === 'validated'
                          ? 'Validé'
                          : e.status === 'rejected'
                            ? 'Refusé'
                            : 'En attente'}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {declaring && b.framework && (
        <DeclareDialog
          book={b}
          onClose={() => setDeclaring(false)}
          onSaved={() => {
            setDeclaring(false);
            toast.success('Acte déclaré : votre encadreur va le valider.');
            book.reload();
          }}
        />
      )}
      {refusing && (
        <RefuseDialog
          onClose={() => setRefusing(null)}
          onConfirm={(c) => void review(refusing, 'rejected', c)}
        />
      )}
    </Card>
  );
}

function DeclareDialog({
  book,
  onClose,
  onSaved,
}: {
  book: LogbookDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const acts = book.competencies.flatMap((c) => c.acts.map((a) => ({ ...a, competency: c.code })));
  const [form, setForm] = useState({
    actId: acts[0]?.id ?? '',
    date: new Date().toISOString().slice(0, 10),
    mode: acts[0]?.mode === 'observe' ? 'observed' : 'performed',
    count: '1',
    note: '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const r = await apiFetch(`/clinical/logbook/${book.internshipId}/entries`, {
      body: { ...form, count: Number(form.count) },
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved();
  }
  return (
    <Dialog open onClose={onClose} title="Déclarer un acte">
      <div className="space-y-4">
        <Alert tone="warning">
          <span className="flex gap-2">
            <ShieldAlert className="size-5 shrink-0" />
            N’écrivez aucune information sur un patient : ni nom, ni numéro de dossier, ni détail
            qui permettrait de le reconnaître.
          </span>
        </Alert>
        <SelectField
          label="Acte"
          value={form.actId}
          onChange={(e) => {
            const a = acts.find((x) => x.id === e.target.value);
            setForm({
              ...form,
              actId: e.target.value,
              mode: a?.mode === 'observe' ? 'observed' : 'performed',
            });
          }}
          error={fieldError(error, 'actId')}
        >
          {acts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.competency} · {a.name}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Date"
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            error={fieldError(error, 'date')}
          />
          <SelectField
            label="Je l’ai"
            value={form.mode}
            onChange={(e) => setForm({ ...form, mode: e.target.value })}
          >
            <option value="observed">observé</option>
            <option value="performed">réalisé sous supervision</option>
          </SelectField>
          <Field
            label="Nombre"
            type="number"
            min={1}
            max={100}
            value={form.count}
            onChange={(e) => setForm({ ...form, count: e.target.value })}
            error={fieldError(error, 'count')}
          />
        </div>
        <Field
          label="Remarque (facultatif)"
          value={form.note}
          maxLength={LOGBOOK_NOTE_MAX}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
          hint={`${LOGBOOK_NOTE_MAX} caractères au plus, sans donnée de patient.`}
          error={fieldError(error, 'note')}
        />
        {error && error.code !== 'VALIDATION_ERROR' && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Déclarer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function RefuseDialog({
  onClose,
  onConfirm,
}: {
  onClose: () => void;
  onConfirm: (comment: string) => void;
}) {
  const [comment, setComment] = useState('');
  return (
    <Dialog open onClose={onClose} title="Refuser l’acte">
      <div className="space-y-4">
        <Field
          label="Motif, pour l’étudiant"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="danger" disabled={!comment.trim()} onClick={() => onConfirm(comment)}>
            Refuser
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
