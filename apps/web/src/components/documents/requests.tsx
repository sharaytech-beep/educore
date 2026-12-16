'use client';

import {
  DOCUMENT_REQUEST_STATUSES,
  DOCUMENT_REQUEST_STATUS_LABELS,
  REQUESTABLE_DOCUMENT_LABELS,
  isLinkedRequestKey,
  matchesLinkedRequest,
  type DocumentRequestDto,
  type GeneratedDocumentDto,
  type PaginatedResult,
} from '@educore/validation';
import { Check, ExternalLink, Inbox, Undo2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan, useMe } from '@/components/providers/me-provider';
import { IconAction } from '@/components/institution/row-actions';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { openDocument } from './registry';
import { RequestStatusBadge, frDateTime } from './shared';

type Action = { kind: 'approve' | 'reject' | 'cancel'; request: DocumentRequestDto };

/** Demandes de documents : la scolarité valide (le document est généré) ou refuse avec un motif. */
export function DocumentRequests({ studentId }: { studentId?: string }) {
  const router = useRouter();
  const me = useMe();
  const canApprove = useCan('documents.request.approve');
  const [status, setStatus] = useState(studentId ? '' : 'pending');
  const [action, setAction] = useState<Action | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const columns: DataColumn<DocumentRequestDto>[] = [
    {
      key: 'createdAt',
      header: 'Demandée le',
      sortKey: 'createdAt',
      render: (r) => (
        <div>
          <p>{frDateTime(r.createdAt)}</p>
          {r.requestedByName && <p className="text-xs text-muted">par {r.requestedByName}</p>}
        </div>
      ),
    },
    ...(studentId
      ? []
      : [
          {
            key: 'student',
            header: 'Étudiant',
            render: (r: DocumentRequestDto) => (
              <div>
                <p className="font-medium text-navy">{r.studentName}</p>
                <p className="text-xs text-muted tabular-nums">{r.matricule}</p>
              </div>
            ),
          },
        ]),
    {
      key: 'kind',
      header: 'Document',
      render: (r) => (
        <div>
          <p className="text-navy">{REQUESTABLE_DOCUMENT_LABELS[r.templateKey]}</p>
          <p className="text-xs text-muted">
            {[r.purpose, r.copies > 1 ? `${r.copies} exemplaires` : null]
              .filter(Boolean)
              .join(' · ') || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'État',
      sortKey: 'status',
      render: (r) => (
        <div>
          <RequestStatusBadge status={r.status} />
          {r.reviewNote && <p className="mt-1 text-xs text-muted">{r.reviewNote}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {r.documentId && (
            <IconAction label="Ouvrir le document" onClick={() => openDocument(r.documentId!)}>
              <ExternalLink className="size-4" />
            </IconAction>
          )}
          {r.status === 'pending' && canApprove && (
            <>
              <IconAction
                label={`Délivrer à ${r.studentName}`}
                onClick={() => setAction({ kind: 'approve', request: r })}
              >
                <Check className="size-4" />
              </IconAction>
              <IconAction
                label={`Refuser la demande de ${r.studentName}`}
                danger
                onClick={() => setAction({ kind: 'reject', request: r })}
              >
                <X className="size-4" />
              </IconAction>
            </>
          )}
          {r.status === 'pending' && (canApprove || r.requestedById === me.user.id) && (
            <IconAction
              label="Annuler la demande"
              onClick={() => setAction({ kind: 'cancel', request: r })}
            >
              <Undo2 className="size-4" />
            </IconAction>
          )}
        </div>
      ),
    },
  ];

  const done = () => {
    setAction(null);
    setReloadKey((k) => k + 1);
  };

  return (
    <>
      <DataTable<DocumentRequestDto>
        endpoint="/document-requests"
        columns={columns}
        params={{ status, studentId }}
        defaultSort="-createdAt"
        unit="demande(s)"
        searchPlaceholder={studentId ? undefined : 'Nom ou matricule…'}
        reloadKey={reloadKey}
        onRowClick={studentId ? undefined : (r) => router.push(`/etudiants/${r.studentId}`)}
        empty={{
          icon: <Inbox className="size-5" />,
          title: status === 'pending' ? 'Aucune demande en attente' : 'Aucune demande',
          description:
            'Les étudiants et la scolarité demandent un certificat, une attestation ou une carte ; la demande validée génère le document.',
        }}
        filters={
          <div className="w-40">
            <SelectField label="État" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous</option>
              {DOCUMENT_REQUEST_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {DOCUMENT_REQUEST_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
        }
      />
      <ReviewDialogs action={action} onClose={() => setAction(null)} onDone={done} />
    </>
  );
}

function ReviewDialogs({
  action,
  onClose,
  onDone,
}: {
  action: Action | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const linked =
    action?.kind === 'approve' && isLinkedRequestKey(action.request.templateKey)
      ? action.request
      : null;
  const issued = useApi<PaginatedResult<GeneratedDocumentDto>>(
    linked ? `/documents?studentId=${linked.studentId}&pageSize=50&sort=-issuedAt` : null,
  );
  const candidates =
    linked && isLinkedRequestKey(linked.templateKey)
      ? (issued.data?.data ?? []).filter(
          (d) => !d.revokedAt && matchesLinkedRequest(linked.templateKey as never, d.templateKey),
        )
      : [];

  function close() {
    setNote('');
    setDocumentId('');
    setError(null);
    onClose();
  }

  async function run() {
    if (!action) return;
    setBusy(true);
    setError(null);
    const { kind, request } = action;
    const result =
      kind === 'cancel'
        ? await apiFetch(`/document-requests/${request.id}/cancel`, { method: 'POST' })
        : await apiFetch(`/document-requests/${request.id}/review`, {
            body: {
              decision: kind,
              note: note || undefined,
              documentId: linked ? documentId || candidates[0]?.id : undefined,
            },
          });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(
      kind === 'approve'
        ? `${REQUESTABLE_DOCUMENT_LABELS[request.templateKey]} délivré(e) à ${request.studentName}.`
        : kind === 'reject'
          ? 'Demande refusée.'
          : 'Demande annulée.',
    );
    setNote('');
    onDone();
  }

  if (linked) {
    const label = REQUESTABLE_DOCUMENT_LABELS[linked.templateKey];
    return (
      <Dialog open onClose={close} title={`Délivrer : ${label}`}>
        <div className="space-y-4">
          <p className="text-sm text-muted">
            {linked.studentName} · {linked.matricule}
            {linked.purpose && <> — « {linked.purpose} »</>}
          </p>
          {issued.loading && !issued.data ? (
            <p className="text-sm text-muted">Recherche des documents émis…</p>
          ) : candidates.length === 0 ? (
            <Alert tone="warning">
              Aucun(e) {label.toLowerCase()} valide n’a encore été émis(e) pour cet étudiant.
              Imprimez-le d’abord depuis Délibérations (relevés de la classe, ou Relevés et
              diplômes), puis revenez délivrer la demande.
            </Alert>
          ) : (
            <SelectField
              label="Document remis à l’étudiant *"
              value={documentId || candidates[0]!.id}
              onChange={(e) => setDocumentId(e.target.value)}
              error={fieldError(error, 'documentId')}
            >
              {candidates.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} — n° {d.number} ({new Date(d.issuedAt).toLocaleDateString('fr-FR')})
                </option>
              ))}
            </SelectField>
          )}
          <p className="text-xs text-muted">
            L’étudiant est prévenu et retrouve le document dans son espace (Documents).
          </p>
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close} disabled={busy}>
              Annuler
            </Button>
            <Button loading={busy} disabled={candidates.length === 0} onClick={() => void run()}>
              Délivrer
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  if (action?.kind === 'reject') {
    return (
      <Dialog open onClose={close} title={`Refuser la demande de ${action.request.studentName}`}>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <TextArea
            label="Motif du refus *"
            value={note}
            onChange={setNote}
            rows={3}
            error={fieldError(error, 'note')}
            hint="Le motif est visible par l’auteur de la demande."
          />
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              Refuser
            </Button>
          </div>
        </form>
      </Dialog>
    );
  }

  return (
    <ConfirmDialog
      open={action !== null}
      title={
        action?.kind === 'approve'
          ? `Délivrer : ${REQUESTABLE_DOCUMENT_LABELS[action.request.templateKey]}`
          : 'Annuler la demande'
      }
      message={
        action?.kind === 'approve'
          ? `Le document de ${action.request.studentName} sera généré, numéroté et enregistré au registre, avec son code de vérification.`
          : 'La demande sera close sans document.'
      }
      confirmLabel={action?.kind === 'approve' ? 'Délivrer le document' : 'Annuler la demande'}
      loading={busy}
      error={error && <Alert tone="error">{error.message}</Alert>}
      onConfirm={() => void run()}
      onClose={close}
    />
  );
}
