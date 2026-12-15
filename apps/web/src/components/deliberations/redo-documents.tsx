'use client';

import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';

const WORDING = {
  bulletin: { plural: 'relevés', title: 'Refaire les relevés' },
  attestation: { plural: 'attestations', title: 'Refaire les attestations' },
  diploma: { plural: 'diplômes', title: 'Refaire les diplômes' },
} as const;

/**
 * « Refaire » les relevés, attestations ou diplômes déjà émis (D-103) : ils sont révoqués avec un motif (la page de
 * vérification de l'ancien QR l'indique), puis les documents refaits reprennent le même numéro à la prochaine
 * impression. Réservé aux rôles qui peuvent révoquer un document.
 */
export function RedoDocumentsButton({
  deliberationIds,
  kind,
  onDone,
}: {
  deliberationIds: string[];
  kind: keyof typeof WORDING;
  onDone: () => void;
}) {
  const canRevoke = useCan('documents.document.revoke');
  const [open, setOpen] = useState(false);
  if (!canRevoke || deliberationIds.length === 0) return null;
  return (
    <>
      <Button
        variant="secondary"
        icon={<RotateCcw className="size-4" />}
        onClick={() => setOpen(true)}
      >
        Refaire
      </Button>
      {open && (
        <RedoDialog
          deliberationIds={deliberationIds}
          kind={kind}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            onDone();
          }}
        />
      )}
    </>
  );
}

function RedoDialog({
  deliberationIds,
  kind,
  onClose,
  onDone,
}: {
  deliberationIds: string[];
  kind: keyof typeof WORDING;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const w = WORDING[kind];
  const [reason, setReason] = useState('Signature et intitulés corrigés');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    let revoked = 0;
    for (const id of deliberationIds) {
      const result = await apiFetch<{ revoked: number }>(`/deliberations/${id}/documents-revoke`, {
        method: 'POST',
        body: { kind, reason },
      });
      if (!result.ok) {
        setBusy(false);
        setError(result.error);
        return;
      }
      revoked += result.data.revoked;
    }
    setBusy(false);
    toast.success(
      revoked > 0
        ? `${revoked} document(s) annulé(s) : imprimez-les à nouveau, ils gardent leur numéro.`
        : `Aucun document émis à refaire.`,
    );
    onDone();
  }

  return (
    <Dialog open onClose={onClose} title={w.title}>
      <div className="space-y-4">
        <Alert tone="warning">
          Tous les {w.plural} déjà émis de cette filière sont annulés. Ils ne sont pas effacés : le
          QR d’un ancien document indique désormais qu’il a été remplacé, avec le motif. Imprimez
          ensuite les {w.plural} comme d’habitude : chacun reprend son numéro, avec la signature, le
          cachet et les intitulés à jour.
        </Alert>
        <TextArea
          label="Motif *"
          value={reason}
          onChange={setReason}
          error={fieldError(error, 'reason')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button
            variant="danger"
            loading={busy}
            disabled={!reason.trim()}
            onClick={() => void submit()}
          >
            Annuler les {w.plural}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
