'use client';

import {
  GENERATED_DOCUMENT_STATUSES,
  GENERATED_DOCUMENT_STATUS_LABELS,
  type GeneratedDocumentDto,
} from '@educore/validation';
import { Ban, ExternalLink, FileStack } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { IconAction } from '@/components/institution/row-actions';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { DocumentStatusBadge, documentKindLabel, frDateTime } from './shared';

const KINDS = [
  'students.school_certificate',
  'students.enrollment_certificate',
  'students.card',
  'admissions.admission',
  'admissions.refusal',
  'deliberations.transcript_components',
  'deliberations.transcript_ranks',
  'deliberations.transcript_summary',
  'deliberations.attestation',
  'deliberations.diploma',
  'deliberations.minutes',
];

/** Ouvre le PDF tel qu'il a été émis (servi par l'API après contrôle de la portée). */
export function openDocument(id: string) {
  window.open(`/api/v1/documents/${id}/file`, '_blank', 'noopener');
}

/** Registre des documents officiels émis : recherche, filtres, ouverture du PDF, révocation motivée. */
export function DocumentsRegistry() {
  const canRevoke = useCan('documents.document.revoke');
  const [status, setStatus] = useState('');
  const [templateKey, setTemplateKey] = useState('');
  const [revoking, setRevoking] = useState<GeneratedDocumentDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const columns: DataColumn<GeneratedDocumentDto>[] = [
    {
      key: 'number',
      header: 'Numéro',
      sortKey: 'number',
      render: (d) => <span className="font-medium text-navy tabular-nums">{d.number}</span>,
    },
    {
      key: 'title',
      header: 'Document',
      sortKey: 'title',
      render: (d) => (
        <div>
          <p className="text-navy">{d.title}</p>
          <p className="text-xs text-muted">{documentKindLabel(d.templateKey)}</p>
        </div>
      ),
    },
    { key: 'holder', header: 'Titulaire', sortKey: 'holderName', render: (d) => d.holderName },
    {
      key: 'issuedAt',
      header: 'Émis le',
      sortKey: 'issuedAt',
      render: (d) => (
        <div>
          <p>{frDateTime(d.issuedAt)}</p>
          {d.issuedByName && <p className="text-xs text-muted">par {d.issuedByName}</p>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'État',
      render: (d) => (
        <div>
          <DocumentStatusBadge status={d.status} />
          {d.revokeReason && <p className="mt-1 text-xs text-muted">{d.revokeReason}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (d) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <IconAction label={`Ouvrir ${d.number}`} onClick={() => openDocument(d.id)}>
            <ExternalLink className="size-4" />
          </IconAction>
          {canRevoke && d.status !== 'revoked' && (
            <IconAction label={`Révoquer ${d.number}`} danger onClick={() => setRevoking(d)}>
              <Ban className="size-4" />
            </IconAction>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable<GeneratedDocumentDto>
        endpoint="/documents"
        columns={columns}
        params={{ status, templateKey }}
        defaultSort="-issuedAt"
        unit="document(s)"
        searchPlaceholder="Numéro, titulaire ou intitulé…"
        reloadKey={reloadKey}
        onRowClick={(d) => openDocument(d.id)}
        empty={{
          icon: <FileStack className="size-5" />,
          title: 'Aucun document émis',
          description:
            'Les certificats, attestations, cartes et lettres de décision émis apparaissent ici, avec leur numéro et leur code de vérification.',
        }}
        filters={
          <>
            <div className="w-56">
              <SelectField
                label="Type"
                value={templateKey}
                onChange={(e) => setTemplateKey(e.target.value)}
              >
                <option value="">Tous</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {documentKindLabel(k)}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="w-40">
              <SelectField label="État" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Tous</option>
                {GENERATED_DOCUMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {GENERATED_DOCUMENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </SelectField>
            </div>
          </>
        }
      />
      <RevokeDialog
        document={revoking}
        onClose={() => setRevoking(null)}
        onDone={() => {
          setRevoking(null);
          setReloadKey((k) => k + 1);
        }}
      />
    </>
  );
}

export function RevokeDialog({
  document,
  onClose,
  onDone,
}: {
  document: GeneratedDocumentDto | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  function close() {
    setReason('');
    setError(null);
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!document) return;
    setSaving(true);
    const result = await apiFetch(`/documents/${document.id}/revoke`, { body: { reason } });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Document ${document.number} révoqué.`);
    setReason('');
    setError(null);
    onDone();
  }

  return (
    <Dialog
      open={document !== null}
      onClose={close}
      title={document ? `Révoquer ${document.number}` : ''}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">
          La page de vérification affichera ce document comme révoqué. Le motif reste interne : il
          n’est jamais montré publiquement. Cette action est définitive.
        </p>
        <TextArea
          label="Motif *"
          value={reason}
          onChange={setReason}
          error={fieldError(error, 'reason')}
          rows={3}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" variant="danger" loading={saving}>
            Révoquer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
