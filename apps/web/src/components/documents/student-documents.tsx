'use client';

import {
  REQUESTABLE_DOCUMENT_KEYS,
  REQUESTABLE_DOCUMENT_LABELS,
  STUDENT_DOCUMENT_KEYS,
  type GeneratedDocumentDto,
  type PaginatedResult,
  type StudentDetail,
  type RequestableDocumentKey,
} from '@educore/validation';
import { Ban, ExternalLink, FilePlus2, Send } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { IconAction } from '@/components/institution/row-actions';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { RevokeDialog, openDocument } from './registry';
import { DocumentRequests } from './requests';
import { DocumentStatusBadge, frDateTime } from './shared';

/** Onglet « Documents émis » de la fiche : délivrer, demander, consulter et révoquer. */
export function StudentIssuedDocuments({ student }: { student: StudentDetail }) {
  const canRead = useCan('documents.document.read');
  const canGenerate = useCan('documents.document.generate');
  const canCards = useCan('documents.card.generate');
  const canRequest = useCan('documents.request.create');
  const canRevoke = useCan('documents.document.revoke');
  const { data, error, loading, reload } = useApi<PaginatedResult<GeneratedDocumentDto>>(
    canRead ? `/documents?studentId=${student.id}&pageSize=50&sort=-issuedAt` : null,
  );
  const [dialog, setDialog] = useState<'issue' | 'request' | null>(null);
  const [revoking, setRevoking] = useState<GeneratedDocumentDto | null>(null);
  const [requestsKey, setRequestsKey] = useState(0);
  const kinds = STUDENT_DOCUMENT_KEYS.filter((k) => k !== 'students.card' || canCards);

  return (
    <div className="space-y-6">
      <Card
        title="Documents émis"
        description="Chaque document porte un numéro unique et un QR qui renvoie à la page publique de vérification."
        actions={
          <div className="flex gap-2">
            {canRequest && !canGenerate && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Send className="size-4" />}
                onClick={() => setDialog('request')}
              >
                Demander un document
              </Button>
            )}
            {canGenerate && (
              <Button
                size="sm"
                icon={<FilePlus2 className="size-4" />}
                onClick={() => setDialog('issue')}
              >
                Délivrer un document
              </Button>
            )}
          </div>
        }
      >
        {!canRead ? (
          <p className="text-sm text-muted">Vous n’avez pas accès au registre des documents.</p>
        ) : loading && !data ? (
          <Loading />
        ) : error ? (
          <LoadError message={error.message} onRetry={reload} />
        ) : !data || data.data.length === 0 ? (
          <EmptyState title="Aucun document émis">
            Les certificats, attestations et cartes délivrés à l’étudiant apparaîtront ici.
          </EmptyState>
        ) : (
          <Table>
            <THead>
              <Th>Numéro</Th>
              <Th>Document</Th>
              <Th>Émis le</Th>
              <Th>Valable jusqu’au</Th>
              <Th>État</Th>
              <Th className="text-right">Actions</Th>
            </THead>
            <tbody>
              {data.data.map((d) => (
                <Tr key={d.id}>
                  <Td className="font-medium text-navy tabular-nums">{d.number}</Td>
                  <Td>{d.title}</Td>
                  <Td>{frDateTime(d.issuedAt)}</Td>
                  <Td>{d.validUntil ? d.validUntil.split('-').reverse().join('/') : '—'}</Td>
                  <Td>
                    <DocumentStatusBadge status={d.status} />
                  </Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <IconAction label={`Ouvrir ${d.number}`} onClick={() => openDocument(d.id)}>
                        <ExternalLink className="size-4" />
                      </IconAction>
                      {canRevoke && d.status !== 'revoked' && (
                        <IconAction
                          label={`Révoquer ${d.number}`}
                          danger
                          onClick={() => setRevoking(d)}
                        >
                          <Ban className="size-4" />
                        </IconAction>
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {canRequest && (
        <Card title="Demandes" description="Demandes de documents pour cet étudiant.">
          <DocumentRequests key={requestsKey} studentId={student.id} />
        </Card>
      )}

      <IssueDialog
        open={dialog !== null}
        mode={dialog ?? 'issue'}
        student={student}
        kinds={dialog === 'request' ? [...REQUESTABLE_DOCUMENT_KEYS] : kinds}
        onClose={() => setDialog(null)}
        onDone={(opened) => {
          setDialog(null);
          reload();
          setRequestsKey((k) => k + 1);
          if (opened) openDocument(opened);
        }}
      />
      <RevokeDialog
        document={revoking}
        onClose={() => setRevoking(null)}
        onDone={() => {
          setRevoking(null);
          reload();
        }}
      />
    </div>
  );
}

function IssueDialog({
  open,
  mode,
  student,
  kinds,
  onClose,
  onDone,
}: {
  open: boolean;
  mode: 'issue' | 'request';
  student: StudentDetail;
  kinds: RequestableDocumentKey[];
  onClose: () => void;
  onDone: (documentId: string | null) => void;
}) {
  const toast = useToast();
  const [templateKey, setKey] = useState<RequestableDocumentKey>('students.school_certificate');
  const [purpose, setPurpose] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  function close() {
    setPurpose('');
    setError(null);
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result =
      mode === 'request'
        ? await apiFetch('/document-requests', {
            body: { studentId: student.id, templateKey, purpose: purpose || undefined },
          })
        : templateKey === 'students.card'
          ? await apiFetch<GeneratedDocumentDto>(`/students/${student.id}/card`, {
              method: 'POST',
            })
          : await apiFetch<GeneratedDocumentDto>(`/students/${student.id}/issued-documents`, {
              body: { templateKey, purpose: purpose || undefined },
            });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPurpose('');
    if (mode === 'request') {
      toast.success('Demande envoyée à la scolarité.');
      onDone(null);
    } else {
      const doc = result.data as GeneratedDocumentDto;
      toast.success(`${REQUESTABLE_DOCUMENT_LABELS[templateKey]} émis(e) : n° ${doc.number}.`);
      onDone(doc.id);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={mode === 'request' ? 'Demander un document' : 'Délivrer un document'}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">
          {student.lastName.toUpperCase()} {student.firstName} · {student.matricule}
        </p>
        <SelectField
          label="Document *"
          value={templateKey}
          onChange={(e) => setKey(e.target.value as RequestableDocumentKey)}
          error={fieldError(error, 'templateKey')}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {REQUESTABLE_DOCUMENT_LABELS[k]}
            </option>
          ))}
        </SelectField>
        {templateKey !== 'students.card' && (
          <Field
            label="Motif (facultatif)"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder={
              templateKey === 'deliberations.transcript'
                ? 'Ex. relevé du semestre 1, 2025-2026 — pour un dossier de bourse'
                : 'Ex. demande de bourse, stage, visa…'
            }
            error={fieldError(error, 'purpose')}
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            {mode === 'request' ? 'Envoyer la demande' : 'Émettre le document'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
