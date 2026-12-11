'use client';

import {
  INVOICE_SOURCE_LABELS,
  type FinanceSettingsDto,
  type InvoiceDetail,
} from '@educore/validation';
import { ArrowLeft, BadgePercent, Ban, FileDown, FileMinus, Pencil, Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { DiscountRequestDialog, DiscountsTable } from './discounts';
import { InvoiceEditor } from './invoices';
import { InvoiceStatusBadge, frDay, parseFcfa } from './shared';

/** Avoir (montant libre dans la limite du reste dû) ou annulation : motif obligatoire. */
function ReasonDialog({
  invoice,
  mode,
  onClose,
  onDone,
}: {
  invoice: InvoiceDetail;
  mode: 'credit' | 'cancel';
  onClose: () => void;
  onDone: (result: InvoiceDetail) => void;
}) {
  const [amount, setAmount] = useState(String(invoice.balance));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<InvoiceDetail>(
      mode === 'credit' ? `/invoices/${invoice.id}/credit-notes` : `/invoices/${invoice.id}/cancel`,
      {
        method: 'POST',
        body: mode === 'credit' ? { amount: parseFcfa(amount), reason } : { reason },
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone(result.data);
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={mode === 'credit' ? 'Établir un avoir' : `Annuler ${invoice.number ?? 'le brouillon'}`}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {mode === 'credit' ? (
          <Field
            label="Montant de l’avoir (FCFA) *"
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={fieldError(error, 'amount')}
            hint={`Au plus le reste dû : ${invoice.balance.toLocaleString('fr-SN')} FCFA.`}
          />
        ) : (
          <Alert tone="warning">
            {invoice.status === 'draft'
              ? 'Le brouillon sera annulé ; il reste consultable.'
              : 'Un avoir du reste dû sera émis et la facture passera « annulée ». Cette opération est définitive.'}
          </Alert>
        )}
        <Field
          label="Motif *"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={fieldError(error, 'reason')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button type="submit" variant={mode === 'cancel' ? 'danger' : 'primary'} loading={busy}>
            {mode === 'credit' ? 'Émettre l’avoir' : 'Annuler la facture'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Facture ou avoir : lignes, échéancier, avoirs, remises et actions selon les droits. */
export function InvoiceView({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const { data, error, loading, reload, mutate } = useApi<InvoiceDetail>(`/invoices/${id}`);
  const canDiscount = useCan('finance.discount.request');
  const settings = useApi<FinanceSettingsDto>(canDiscount ? '/finance/settings' : null).data;
  const [dialog, setDialog] = useState<'edit' | 'issue' | 'credit' | 'cancel' | 'discount' | null>(
    null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const inv = data;
  const credit = inv.kind === 'credit_note';

  async function issue() {
    setBusy('issue');
    setActionError(null);
    const result = await apiFetch<InvoiceDetail>(`/invoices/${inv.id}/issue`, { method: 'POST' });
    setBusy(null);
    setDialog(null);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    mutate(result.data);
    toast.success(`Facture émise : ${result.data.number}.`);
  }

  async function pdf() {
    setBusy('pdf');
    setActionError(null);
    const result = await openPdf(`/invoices/${inv.id}/pdf`);
    setBusy(null);
    if (!result.ok) setActionError(result.error);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/finances"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            <ArrowLeft className="size-4" />
            Factures
          </Link>
          <h1 className="mt-2 flex flex-wrap items-center gap-3 text-2xl font-semibold text-navy">
            {credit ? 'Avoir' : 'Facture'} {inv.number ?? '(brouillon)'}
            <InvoiceStatusBadge status={inv.status} />
          </h1>
          <p className="mt-1 text-sm text-muted">
            <Link href={`/etudiants/${inv.studentId}`} className="text-primary hover:underline">
              {inv.studentName}
            </Link>{' '}
            · {inv.matricule}
            {inv.thirdPartyName ? ` · facturé à ${inv.thirdPartyName}` : ''}
            {inv.academicYearName ? ` · ${inv.academicYearName}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={busy === 'pdf'} onClick={() => void pdf()}>
            <FileDown className="size-4" />
            PDF
          </Button>
          {inv.can.edit && (
            <Button variant="secondary" onClick={() => setDialog('edit')}>
              <Pencil className="size-4" />
              Modifier
            </Button>
          )}
          {inv.can.issue && (
            <Button onClick={() => setDialog('issue')}>
              <Send className="size-4" />
              Émettre
            </Button>
          )}
          {inv.can.discount && (
            <Button variant="secondary" onClick={() => setDialog('discount')}>
              <BadgePercent className="size-4" />
              Remise
            </Button>
          )}
          {inv.can.creditNote && (
            <Button variant="secondary" onClick={() => setDialog('credit')}>
              <FileMinus className="size-4" />
              Avoir
            </Button>
          )}
          {inv.can.cancel && (
            <Button variant="danger" onClick={() => setDialog('cancel')}>
              <Ban className="size-4" />
              Annuler
            </Button>
          )}
        </div>
      </div>

      {actionError && <Alert tone="error">{actionError.message}</Alert>}
      {inv.status === 'cancelled' && inv.cancelReason && (
        <Alert tone="warning">Annulée : {inv.cancelReason}</Alert>
      )}
      {credit && (
        <Alert tone="info">
          Avoir sur la facture <b>{inv.creditedInvoiceNumber}</b>
          {inv.reason ? ` — motif : ${inv.reason}` : ''}.
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Détail">
          <Table>
            <THead>
              <Tr>
                <Th>Désignation</Th>
                <Th align="right">Qté</Th>
                <Th align="right">Prix unitaire</Th>
                <Th align="right">Montant</Th>
              </Tr>
            </THead>
            <tbody>
              {inv.lines.map((l) => (
                <Tr key={l.id}>
                  <Td>
                    <p className={l.kind === 'discount' ? 'text-success' : 'text-navy'}>
                      {l.label}
                    </p>
                    {l.feeTypeName && <p className="text-xs text-muted">{l.feeTypeName}</p>}
                  </Td>
                  <Td align="right">{l.quantity}</Td>
                  <Td align="right">
                    <MoneyDisplay amount={l.unitAmount} />
                  </Td>
                  <Td align="right">
                    <MoneyDisplay amount={l.amount} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card title="Montants">
          <dl className="space-y-2 text-sm">
            <Row
              label={credit ? 'Montant de l’avoir' : 'Total'}
              value={<MoneyDisplay amount={inv.total} />}
              strong
            />
            {!credit && (
              <>
                <Row label="Avoirs" value={<MoneyDisplay amount={inv.creditedAmount} />} />
                <Row label="Payé" value={<MoneyDisplay amount={inv.paidAmount} />} />
                <Row label="Reste dû" value={<MoneyDisplay amount={inv.balance} />} strong />
              </>
            )}
          </dl>
          <dl className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-muted">
            <p>Origine : {INVOICE_SOURCE_LABELS[inv.source]}</p>
            {inv.structureName && <p>Grille : {inv.structureName}</p>}
            {inv.planName && <p>Plan : {inv.planName}</p>}
            {inv.issuedAt && (
              <p>
                Émise le {frDay(inv.issueDate)}
                {inv.issuedBy ? ` par ${inv.issuedBy}` : ''}
              </p>
            )}
            {inv.createdBy && <p>Saisie par {inv.createdBy}</p>}
            {inv.notes && <p>Observations : {inv.notes}</p>}
          </dl>
        </Card>
      </div>

      {!credit && inv.installments.length > 0 && (
        <Card
          title="Échéancier"
          description="Les avoirs allègent les dernières échéances ; les paiements règlent les premières."
        >
          <Table>
            <THead>
              <Tr>
                <Th>Échéance</Th>
                <Th>Date limite</Th>
                <Th align="right">Montant</Th>
                <Th align="right">Avoirs</Th>
                <Th align="right">Payé</Th>
                <Th align="right">Reste</Th>
              </Tr>
            </THead>
            <tbody>
              {inv.installments.map((i) => (
                <Tr key={i.id}>
                  <Td>{i.label}</Td>
                  <Td className={i.overdue ? 'font-medium text-danger' : undefined}>
                    {frDay(i.dueDate)}
                    {i.overdue && ' · en retard'}
                  </Td>
                  <Td align="right">
                    <MoneyDisplay amount={i.amount} />
                  </Td>
                  <Td align="right">{i.credited ? <MoneyDisplay amount={i.credited} /> : '—'}</Td>
                  <Td align="right">{i.paid ? <MoneyDisplay amount={i.paid} /> : '—'}</Td>
                  <Td align="right">
                    <MoneyDisplay amount={i.remaining} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {inv.creditNotes.length > 0 && (
        <Card title="Avoirs">
          <Table>
            <THead>
              <Tr>
                <Th>Numéro</Th>
                <Th>Date</Th>
                <Th>Motif</Th>
                <Th align="right">Montant</Th>
              </Tr>
            </THead>
            <tbody>
              {inv.creditNotes.map((c) => (
                <Tr
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/finances/factures/${c.id}`)}
                >
                  <Td className="font-medium text-primary">{c.number}</Td>
                  <Td>{frDay(c.issueDate)}</Td>
                  <Td>{c.reason}</Td>
                  <Td align="right">
                    <MoneyDisplay amount={c.total} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {inv.discounts.length > 0 && (
        <Card title="Remises">
          <DiscountsTable rows={inv.discounts} onChanged={reload} />
        </Card>
      )}

      {dialog === 'edit' && (
        <InvoiceEditor
          invoice={inv}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            mutate(saved);
            setDialog(null);
            toast.success('Brouillon enregistré.');
          }}
        />
      )}
      <ConfirmDialog
        open={dialog === 'issue'}
        title="Émettre la facture"
        message={
          <>
            La facture recevra son numéro définitif et ne pourra plus être modifiée (seulement
            corrigée par un avoir). Total : <MoneyDisplay amount={inv.total} />.
          </>
        }
        confirmLabel="Émettre"
        loading={busy === 'issue'}
        onConfirm={() => void issue()}
        onClose={() => setDialog(null)}
      />
      {(dialog === 'credit' || dialog === 'cancel') && (
        <ReasonDialog
          invoice={inv}
          mode={dialog}
          onClose={() => setDialog(null)}
          onDone={(result) => {
            setDialog(null);
            if (dialog === 'credit') {
              toast.success(`Avoir ${result.number} émis.`);
              reload();
            } else {
              mutate(result);
              toast.success('Facture annulée.');
            }
          }}
        />
      )}
      {dialog === 'discount' && (
        <DiscountRequestDialog
          invoice={inv}
          threshold={settings?.discountApprovalThreshold ?? null}
          onClose={() => setDialog(null)}
          onSaved={(d) => {
            setDialog(null);
            toast.success(
              d.status === 'approved'
                ? 'Remise appliquée.'
                : 'Remise enregistrée : en attente de validation.',
            );
            reload();
          }}
        />
      )}
    </div>
  );
}

function Row({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={strong ? 'font-semibold text-navy' : 'text-navy'}>{value}</dd>
    </div>
  );
}
