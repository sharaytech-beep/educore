'use client';

import {
  GRADE_CORRECTION_STATUSES,
  GRADE_CORRECTION_STATUS_LABELS,
  type GradeCorrectionDto,
} from '@educore/validation';
import { FileClock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { CorrectionStatusBadge } from './shared';

/** Demandes de correction de notes verrouillées : l'enseignant suit les siennes, la direction les examine. */
export function CorrectionsTable() {
  const toast = useToast();
  const canApprove = useCan('grades.correction.approve');
  const [status, setStatus] = useState(canApprove ? 'pending' : '');
  const [reviewing, setReviewing] = useState<GradeCorrectionDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const columns: DataColumn<GradeCorrectionDto>[] = [
    {
      key: 'student',
      header: 'Étudiant',
      render: (c) => (
        <div>
          <p className="font-medium text-navy">{c.studentName}</p>
          <p className="text-xs text-muted">{c.matricule}</p>
        </div>
      ),
    },
    {
      key: 'assessment',
      header: 'Évaluation',
      render: (c) => (
        <div>
          <Link
            href={`/notes/evaluation/${c.assessmentId}`}
            className="text-primary hover:underline"
          >
            {c.assessmentTitle}
          </Link>
          <p className="text-xs text-muted">
            {c.subjectName} · {c.className}
          </p>
        </div>
      ),
    },
    {
      key: 'change',
      header: 'Note',
      render: (c) => (
        <span className="whitespace-nowrap">
          <span className="text-muted line-through">{c.old}</span> →{' '}
          <strong className="text-navy">{c.new}</strong>
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Motif',
      render: (c) => (
        <div>
          <p>{c.reason}</p>
          <p className="text-xs text-muted">
            {c.requestedByName ?? '—'}, le {new Date(c.requestedAt).toLocaleDateString('fr-FR')}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'État',
      render: (c) => (
        <div>
          <CorrectionStatusBadge status={c.status} />
          {c.reviewedByName && (
            <p className="mt-1 text-xs text-muted">
              {c.reviewedByName}
              {c.reviewNote ? ` : ${c.reviewNote}` : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (c) =>
        canApprove && c.status === 'pending' ? (
          <Button size="sm" variant="secondary" onClick={() => setReviewing(c)}>
            Examiner
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable<GradeCorrectionDto>
        endpoint="/grade-corrections"
        columns={columns}
        params={{ status: status || undefined }}
        unit="demande(s)"
        reloadKey={reloadKey}
        filters={
          <div className="w-44">
            <SelectField label="État" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous</option>
              {GRADE_CORRECTION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {GRADE_CORRECTION_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
        }
        empty={{
          icon: <FileClock className="size-5" />,
          title:
            status === 'pending' ? 'Aucune demande à examiner' : 'Aucune demande de correction',
          description:
            'Une note validée est verrouillée : l’enseignant demande une correction depuis la grille, la direction l’approuve ou la refuse.',
        }}
      />
      {reviewing && (
        <ReviewDialog
          correction={reviewing}
          onClose={() => setReviewing(null)}
          onDone={(c) => {
            toast.success(
              c.status === 'approved'
                ? 'Correction approuvée : la note est modifiée.'
                : 'Correction refusée.',
            );
            setReviewing(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}

function ReviewDialog({
  correction: c,
  onClose,
  onDone,
}: {
  correction: GradeCorrectionDto;
  onClose: () => void;
  onDone: (c: GradeCorrectionDto) => void;
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<'approved' | 'rejected' | null>(null);

  async function decide(status: 'approved' | 'rejected') {
    setBusy(status);
    setError(null);
    const result = await apiFetch<GradeCorrectionDto>(`/grade-corrections/${c.id}/review`, {
      body: { status, note },
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone(result.data);
  }

  return (
    <Dialog open onClose={onClose} title={`Correction — ${c.studentName}`}>
      <div className="space-y-4">
        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Évaluation</dt>
          <dd>
            {c.assessmentTitle} ({c.subjectName}, {c.className})
          </dd>
          <dt className="text-muted">Note</dt>
          <dd>
            {c.old} → <strong>{c.new}</strong>
          </dd>
          <dt className="text-muted">Motif</dt>
          <dd>{c.reason}</dd>
          <dt className="text-muted">Demandée par</dt>
          <dd>{c.requestedByName ?? '—'}</dd>
        </dl>
        <TextArea
          label="Commentaire (obligatoire en cas de refus)"
          value={note}
          onChange={setNote}
          rows={2}
          error={fieldError(error, 'note')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={!!busy}>
            Fermer
          </Button>
          <Button
            variant="danger"
            loading={busy === 'rejected'}
            onClick={() => void decide('rejected')}
          >
            Refuser
          </Button>
          <Button loading={busy === 'approved'} onClick={() => void decide('approved')}>
            Approuver
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
