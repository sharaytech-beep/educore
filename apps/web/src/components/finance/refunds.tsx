'use client';

import {
  REFUND_STATUSES,
  REFUND_STATUS_LABELS,
  type PaymentMethodDto,
  type RefundDto,
} from '@educore/validation';
import { Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { Row, RefundStatusBadge } from './payments';
import { frDay } from './shared';

/** Remboursements de trop-perçus : demande, validation par un second responsable, versement. */
export function RefundsList() {
  const [status, setStatus] = useState('pending');
  const [selected, setSelected] = useState<RefundDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const columns: DataColumn<RefundDto>[] = [
    {
      key: 'requestedAt',
      header: 'Demandé le',
      sortKey: 'createdAt',
      render: (r) => (
        <div>
          <p>{frDay(r.requestedAt)}</p>
          {r.requestedBy && <p className="text-xs text-muted">par {r.requestedBy}</p>}
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Étudiant',
      render: (r) => (
        <div>
          <p className="text-navy">{r.studentName}</p>
          <p className="text-xs text-muted">sur {r.paymentReference}</p>
        </div>
      ),
    },
    { key: 'reason', header: 'Motif', render: (r) => r.reason },
    {
      key: 'amount',
      header: 'Montant',
      sortKey: 'amount',
      align: 'right',
      render: (r) => <MoneyDisplay amount={r.amount} />,
    },
    { key: 'status', header: 'Statut', render: (r) => <RefundStatusBadge status={r.status} /> },
  ];
  return (
    <>
      <DataTable<RefundDto>
        endpoint="/refunds"
        params={{ status: status || undefined }}
        columns={columns}
        unit="remboursement(s)"
        defaultSort="-createdAt"
        searchPlaceholder="Étudiant, reçu, motif…"
        reloadKey={reloadKey}
        onRowClick={setSelected}
        filters={
          <FilterSelect label="Statut" value={status} onChange={setStatus}>
            <option value="">Tous les statuts</option>
            {REFUND_STATUSES.map((s) => (
              <option key={s} value={s}>
                {REFUND_STATUS_LABELS[s]}
              </option>
            ))}
          </FilterSelect>
        }
        empty={{
          icon: <Undo2 className="size-5" />,
          title: 'Aucun remboursement',
          description:
            'Un remboursement se demande depuis un paiement qui présente un trop-perçu (fiche du paiement).',
        }}
      />
      {selected && (
        <RefundDialog
          refund={selected}
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}

type Action = 'approve' | 'reject' | 'pay' | 'cancel';

/** Détail d'un remboursement et décision selon les droits (jamais validé par son demandeur). */
function RefundDialog({
  refund,
  onClose,
  onChanged,
}: {
  refund: RefundDto;
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const methods = (
    useApi<PaymentMethodDto[]>(refund.can.pay ? '/finance/payment-methods' : null).data ?? []
  ).filter((m) => m.active);
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState('');
  const [methodId, setMethodId] = useState('');
  const [payoutReference, setPayoutReference] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(a: Action) {
    setBusy(true);
    setError(null);
    const body =
      a === 'pay' ? { methodId, payoutReference: payoutReference || null } : { note: note || null };
    const result = await apiFetch<RefundDto>(`/refunds/${refund.id}/${a}`, {
      method: 'POST',
      body,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(
      {
        approve: 'Remboursement validé.',
        reject: 'Remboursement refusé.',
        pay: 'Remboursement versé.',
        cancel: 'Demande annulée.',
      }[a],
    );
    onChanged();
  }

  const can = refund.can;
  return (
    <Dialog open onClose={onClose} title="Remboursement">
      <div className="space-y-4">
        <dl className="space-y-2 text-sm">
          <Row label="Étudiant" value={refund.studentName} />
          <Row
            label="Paiement"
            value={
              <Link
                href={`/finances/paiements/${refund.paymentId}`}
                className="text-primary hover:underline"
              >
                {refund.paymentReference}
              </Link>
            }
          />
          <Row label="Montant" value={<MoneyDisplay amount={refund.amount} />} strong />
          <Row label="Statut" value={<RefundStatusBadge status={refund.status} />} />
          <Row
            label="Demandé"
            value={`${frDay(refund.requestedAt)}${refund.requestedBy ? ` par ${refund.requestedBy}` : ''}`}
          />
          {refund.decidedAt && (
            <Row
              label="Décision"
              value={`${frDay(refund.decidedAt)}${refund.decidedBy ? ` par ${refund.decidedBy}` : ''}`}
            />
          )}
          {refund.paidAt && (
            <Row
              label="Versé"
              value={`${frDay(refund.paidAt)} · ${refund.methodLabel ?? ''}${refund.payoutReference ? ` · ${refund.payoutReference}` : ''}`}
            />
          )}
        </dl>
        <p className="rounded-lg bg-surface px-3 py-2 text-sm text-navy">Motif : {refund.reason}</p>
        {refund.decisionNote && (
          <p className="text-sm text-muted">Observation : {refund.decisionNote}</p>
        )}

        {action === 'pay' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Mode de versement *"
              value={methodId}
              onChange={(e) => setMethodId(e.target.value)}
              error={fieldError(error, 'methodId')}
            >
              <option value="">Choisir…</option>
              {methods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </SelectField>
            <Field
              label="Référence du versement"
              value={payoutReference}
              onChange={(e) => setPayoutReference(e.target.value)}
              error={fieldError(error, 'payoutReference')}
            />
            <p className="text-xs text-muted sm:col-span-2">
              En espèces, la somme sort de votre caisse ouverte.
            </p>
          </div>
        )}
        {(action === 'approve' || action === 'reject' || action === 'cancel') && (
          <Field
            label={action === 'approve' ? 'Observation' : 'Motif *'}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            error={fieldError(error, 'note')}
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          {action ? (
            <>
              <Button variant="subtle" onClick={() => setAction(null)} disabled={busy}>
                Retour
              </Button>
              <Button
                variant={action === 'reject' || action === 'cancel' ? 'danger' : 'primary'}
                loading={busy}
                onClick={() => void submit(action)}
              >
                {
                  {
                    approve: 'Valider',
                    reject: 'Refuser',
                    pay: 'Confirmer le versement',
                    cancel: 'Annuler la demande',
                  }[action]
                }
              </Button>
            </>
          ) : (
            <>
              {can.cancel && (
                <Button variant="subtle" onClick={() => setAction('cancel')}>
                  Annuler la demande
                </Button>
              )}
              {can.approve && (
                <>
                  <Button variant="danger" onClick={() => setAction('reject')}>
                    Refuser
                  </Button>
                  <Button onClick={() => setAction('approve')}>Valider</Button>
                </>
              )}
              {can.pay && <Button onClick={() => setAction('pay')}>Verser</Button>}
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
