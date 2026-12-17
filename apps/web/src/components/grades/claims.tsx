'use client';

import {
  GRADE_CLAIM_STATUSES,
  GRADE_CLAIM_STATUS_LABELS,
  GRADE_CORRECTION_STATUS_LABELS,
  type GradeClaimDto,
  type GradeClaimStatus,
} from '@educore/validation';
import { MessageSquareWarning } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { parseGrade } from './shared';

const TONES: Record<GradeClaimStatus, 'warning' | 'success' | 'neutral'> = {
  pending: 'warning',
  founded: 'success',
  rejected: 'neutral',
};

export function ClaimStatusBadge({ status }: { status: GradeClaimStatus }) {
  return <Badge tone={TONES[status]}>{GRADE_CLAIM_STATUS_LABELS[status]}</Badge>;
}

/**
 * Réclamations des étudiants sur leurs notes (D-108) : l'enseignant de la matière répond ; fondée, la note corrigée
 * part en demande de correction que la direction des études approuve.
 */
export function ClaimsTable() {
  const toast = useToast();
  const [status, setStatus] = useState<string>('pending');
  const [answering, setAnswering] = useState<GradeClaimDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const columns: DataColumn<GradeClaimDto>[] = [
    {
      key: 'student',
      header: 'Étudiant',
      render: (c) => (
        <div>
          <p className="font-medium text-navy">{c.studentName}</p>
          <p className="text-xs text-muted">
            {c.matricule} · {c.className}
          </p>
        </div>
      ),
    },
    {
      key: 'assessment',
      header: 'Évaluation',
      render: (c) => (
        <div>
          <p className="font-medium text-navy">{c.assessmentTitle}</p>
          <p className="text-xs text-muted">{c.subjectName}</p>
        </div>
      ),
    },
    {
      key: 'grade',
      header: 'Note',
      render: (c) => <strong className="whitespace-nowrap text-navy">{c.grade}</strong>,
    },
    {
      key: 'reason',
      header: 'Réclamation',
      render: (c) => (
        <div className="max-w-sm">
          <p className="whitespace-pre-line">{c.reason}</p>
          <p className="text-xs text-muted">
            le {new Date(c.createdAt).toLocaleDateString('fr-FR')}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'État',
      render: (c) => (
        <div className="max-w-xs space-y-1">
          <ClaimStatusBadge status={c.status} />
          {c.response && (
            <p className="text-xs text-muted">
              {c.respondedByName ? `${c.respondedByName} : ` : ''}
              {c.response}
            </p>
          )}
          {c.correction && (
            <p className="text-xs text-muted">
              Note proposée {c.correction.newGrade} —{' '}
              {GRADE_CORRECTION_STATUS_LABELS[c.correction.status].toLowerCase()}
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
        c.canRespond && c.status === 'pending' ? (
          <Button size="sm" variant="secondary" onClick={() => setAnswering(c)}>
            Répondre
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable<GradeClaimDto>
        endpoint="/grade-claims"
        columns={columns}
        params={{ status: status || undefined }}
        unit="réclamation(s)"
        reloadKey={reloadKey}
        filters={
          <div className="w-44">
            <SelectField label="État" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Toutes</option>
              {GRADE_CLAIM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {GRADE_CLAIM_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
        }
        empty={{
          icon: <MessageSquareWarning className="size-5" />,
          title: status === 'pending' ? 'Aucune réclamation en attente' : 'Aucune réclamation',
          description:
            'L’étudiant réclame sur une note validée depuis son espace ; l’enseignant de la matière y répond ici.',
        }}
      />
      {answering && (
        <RespondDialog
          claim={answering}
          onClose={() => setAnswering(null)}
          onDone={(c) => {
            toast.success(
              c.status === 'founded'
                ? 'Réclamation fondée : la note corrigée est transmise à la direction pour approbation.'
                : 'Réponse envoyée à l’étudiant.',
            );
            setAnswering(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}

function RespondDialog({
  claim: c,
  onClose,
  onDone,
}: {
  claim: GradeClaimDto;
  onClose: () => void;
  onDone: (c: GradeClaimDto) => void;
}) {
  const [decision, setDecision] = useState<'founded' | 'rejected'>('rejected');
  const [response, setResponse] = useState('');
  const [grade, setGrade] = useState('');
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    setGradeError(null);
    let corrected = {};
    if (decision === 'founded') {
      const text = grade.trim();
      const levels = /[A-Z]/i.test(text) && !/^(ABS|ABSENT|DISP)$/i.test(text);
      const parsed = parseGrade(text, levels);
      if (parsed.kind === 'clear') return setGradeError('Indiquez la note corrigée.');
      if (parsed.kind === 'invalid') return setGradeError(parsed.message);
      const { kind: _kind, ...value } = parsed;
      corrected = value;
    }
    setBusy(true);
    const result = await apiFetch<GradeClaimDto>(`/grade-claims/${c.id}/respond`, {
      body: { decision, response, ...corrected },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone(result.data);
  }

  return (
    <Dialog open onClose={onClose} title={`Réclamation — ${c.studentName}`}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Évaluation</dt>
          <dd>
            {c.assessmentTitle} ({c.subjectName}, {c.className})
          </dd>
          <dt className="text-muted">Note actuelle</dt>
          <dd className="font-semibold text-navy">{c.grade}</dd>
          <dt className="text-muted">Réclamation</dt>
          <dd className="whitespace-pre-line">{c.reason}</dd>
        </dl>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Décision *"
            value={decision}
            onChange={(e) => setDecision(e.target.value as 'founded' | 'rejected')}
          >
            <option value="rejected">Non fondée (la note reste)</option>
            <option value="founded">Fondée (corriger la note)</option>
          </SelectField>
          {decision === 'founded' && (
            <Field
              label="Note corrigée *"
              value={grade}
              placeholder="ex. 14,5 ou ABS"
              onChange={(e) => setGrade(e.target.value)}
              error={
                gradeError ??
                fieldError(error, 'state') ??
                fieldError(error, 'value') ??
                fieldError(error, 'levelCode')
              }
            />
          )}
        </div>
        {decision === 'founded' && (
          <p className="text-sm text-muted">
            La note ne change qu’après approbation de la direction des études (onglet Corrections).
          </p>
        )}
        <TextArea
          label="Réponse à l’étudiant *"
          value={response}
          onChange={setResponse}
          rows={3}
          error={fieldError(error, 'response')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Envoyer la réponse
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Dépôt d'une réclamation par l'étudiant sur sa note d'une évaluation validée. */
export function ClaimDialog({
  assessmentId,
  title,
  grade,
  onClose,
  onDone,
}: {
  assessmentId: string;
  title: string;
  grade: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<GradeClaimDto>('/grade-claims', {
      body: { assessmentId, reason },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone();
  }

  return (
    <Dialog open onClose={onClose} title={`Réclamation — ${title}`}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm text-muted">
          Votre note : <strong className="text-navy">{grade}</strong>. Expliquez précisément ce qui
          vous semble erroné (question non comptée, erreur de report…). L’enseignant vous répondra
          dans votre espace ; si la réclamation est fondée, la note corrigée est validée par la
          direction des études.
        </p>
        <TextArea
          label="Motif de la réclamation *"
          value={reason}
          onChange={setReason}
          rows={4}
          error={fieldError(error, 'reason')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Envoyer la réclamation
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
