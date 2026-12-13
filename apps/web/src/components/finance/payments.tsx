'use client';

import {
  PAYMENT_CHANNEL_LABELS,
  PAYMENT_STATUS_LABELS,
  REFUND_STATUS_LABELS,
  type CashSessionDetail,
  type PaymentDetail,
  type PaymentDto,
  type PaymentMethodDto,
  type PaymentStatus,
  type RefundDto,
  type RefundStatus,
  type StudentFinanceDto,
} from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { ArrowLeft, Ban, FileDown, HandCoins, Plus, Undo2, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { StudentPicker } from './invoices';
import { frDay, parseFcfa } from './shared';

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <Badge tone={status === 'valid' ? 'success' : 'neutral'}>{PAYMENT_STATUS_LABELS[status]}</Badge>
  );
}

const REFUND_TONES: Record<RefundStatus, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  approved: 'info',
  paid: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export function RefundStatusBadge({ status }: { status: RefundStatus }) {
  return <Badge tone={REFUND_TONES[status]}>{REFUND_STATUS_LABELS[status]}</Badge>;
}

/** Ouvre le reçu d'un paiement (régénéré par l'API s'il manque). */
export async function openReceipt(id: string) {
  return openPdf(`/payments/${id}/receipt`);
}

/** Liste des paiements : filtres, recherche, exports, saisie au guichet. */
export function PaymentsList() {
  const router = useRouter();
  const canCreate = useCan('finance.payment.create');
  const methods = useApi<PaymentMethodDto[]>('/finance/payment-methods').data ?? [];
  const [status, setStatus] = useState('');
  const [methodId, setMethodId] = useState('');
  const [channel, setChannel] = useState('');
  const [withCredit, setWithCredit] = useState('');
  const [creating, setCreating] = useState(false);
  const params = {
    status: status || undefined,
    methodId: methodId || undefined,
    channel: channel || undefined,
    withCredit: withCredit || undefined,
  };
  const query = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => !!e[1]),
  ).toString();
  const columns: DataColumn<PaymentDto>[] = [
    {
      key: 'reference',
      header: 'Reçu',
      sortKey: 'reference',
      render: (r) => <span className="font-medium text-navy">{r.reference}</span>,
    },
    { key: 'paidOn', header: 'Date', sortKey: 'paidOn', render: (r) => frDay(r.paidOn) },
    {
      key: 'student',
      header: 'Étudiant',
      render: (r) => (
        <div>
          <p className="text-navy">{r.studentName}</p>
          <p className="text-xs text-muted">
            {r.matricule}
            {r.payerName ? ` · versé par ${r.payerName}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'method',
      header: 'Mode',
      render: (r) => (
        <div>
          <p>{r.methodLabel}</p>
          {r.externalReference && <p className="text-xs text-muted">{r.externalReference}</p>}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Montant',
      sortKey: 'amount',
      align: 'right',
      render: (r) => <MoneyDisplay amount={r.amount} />,
    },
    {
      key: 'credit',
      header: 'Trop-perçu',
      align: 'right',
      render: (r) => (r.credit > 0 ? <MoneyDisplay amount={r.credit} /> : '—'),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1">
          <PaymentStatusBadge status={r.status} />
          {r.channel === 'online' && <Badge tone="info">En ligne</Badge>}
          {r.channel === 'declared' && <Badge tone="info">Déclaré</Badge>}
        </div>
      ),
    },
  ];
  return (
    <>
      <DataTable<PaymentDto>
        endpoint="/payments"
        params={params}
        columns={columns}
        unit="paiement(s)"
        defaultSort="-paidOn"
        searchPlaceholder="Reçu, étudiant, matricule, référence…"
        exportPath={`/payments/export${query ? `?${query}` : ''}`}
        pdfExportPath={`/payments/export.pdf${query ? `?${query}` : ''}`}
        onRowClick={(r) => router.push(`/finances/paiements/${r.id}`)}
        filters={
          <>
            <FilterSelect label="Statut" value={status} onChange={setStatus}>
              <option value="">Tous les statuts</option>
              <option value="valid">{PAYMENT_STATUS_LABELS.valid}</option>
              <option value="cancelled">{PAYMENT_STATUS_LABELS.cancelled}</option>
            </FilterSelect>
            <FilterSelect label="Mode" value={methodId} onChange={setMethodId}>
              <option value="">Tous les modes</option>
              {methods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Canal" value={channel} onChange={setChannel}>
              <option value="">Guichet et en ligne</option>
              <option value="counter">{PAYMENT_CHANNEL_LABELS.counter}</option>
              <option value="online">{PAYMENT_CHANNEL_LABELS.online}</option>
              <option value="declared">{PAYMENT_CHANNEL_LABELS.declared}</option>
            </FilterSelect>
            <FilterSelect label="Trop-perçu" value={withCredit} onChange={setWithCredit}>
              <option value="">Avec ou sans trop-perçu</option>
              <option value="true">Avec un trop-perçu disponible</option>
            </FilterSelect>
          </>
        }
        actions={
          canCreate && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              Enregistrer un paiement
            </Button>
          )
        }
        empty={{
          icon: <Wallet className="size-5" />,
          title: 'Aucun paiement',
          description:
            'Les paiements saisis au guichet et ceux confirmés par Wave apparaissent ici, avec leur reçu.',
        }}
      />
      {creating && (
        <PaymentDialog
          onClose={() => setCreating(false)}
          onSaved={(p) => router.push(`/finances/paiements/${p.id}`)}
        />
      )}
    </>
  );
}

type OpenInvoice = StudentFinanceDto['invoices'][number];

const isOpen = (i: OpenInvoice) =>
  i.kind === 'invoice' &&
  (i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue') &&
  i.balance > 0;

/**
 * Saisie d'un paiement au guichet. Affectation automatique (échéances les plus anciennes d'abord) ou choisie
 * facture par facture ; ce qui n'est pas affecté reste en trop-perçu. Les espèces exigent une caisse ouverte.
 */
export function PaymentDialog({
  student,
  invoiceId,
  onClose,
  onSaved,
}: {
  student?: { id: string; label: string };
  invoiceId?: string;
  onClose: () => void;
  onSaved: (payment: PaymentDetail) => void;
}) {
  const toast = useToast();
  const canCash = useCan('finance.cash.operate');
  const [who, setWho] = useState<{ id: string; label: string } | null>(student ?? null);
  const finances = useApi<StudentFinanceDto>(who ? `/students/${who.id}/finances` : null);
  const methods = (useApi<PaymentMethodDto[]>('/finance/payment-methods').data ?? []).filter(
    (m) => m.active,
  );
  const session = useApi<CashSessionDetail | null>(canCash ? '/cash/sessions/current' : null);
  const invoices = (finances.data?.invoices ?? []).filter(isOpen);
  const preset = invoices.find((i) => i.id === invoiceId);
  const [methodId, setMethodId] = useState('');
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(todayIso());
  const [externalReference, setExternalReference] = useState('');
  const [payerName, setPayerName] = useState('');
  const [notes, setNotes] = useState('');
  const [manual, setManual] = useState(!!invoiceId);
  const [split, setSplit] = useState<Record<string, string>>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const method = methods.find((m) => m.id === methodId);
  const cash = method?.kind === 'cash';
  const value = parseFcfa(amount);
  // Montant par défaut : le reste dû de la facture choisie, une fois les factures chargées.
  const shownAmount = amount === '' && preset ? String(preset.balance) : amount;
  const effective = amount === '' && preset ? preset.balance : value;
  const allocationOf = (inv: OpenInvoice) =>
    split[inv.id] ?? (inv.id === invoiceId ? String(Math.min(inv.balance, effective || 0)) : '');
  const allocated = invoices.reduce((s, i) => s + (parseFcfa(allocationOf(i)) || 0), 0);

  async function submit() {
    if (!who) {
      setError({ status: 400, code: 'VALIDATION', message: 'Choisissez l’étudiant.' });
      return;
    }
    setBusy(true);
    setError(null);
    const allocations = manual
      ? invoices
          .map((i) => ({ invoiceId: i.id, amount: parseFcfa(allocationOf(i)) }))
          .filter((a) => a.amount > 0)
      : undefined;
    const result = await apiFetch<PaymentDetail>('/payments', {
      method: 'POST',
      body: {
        studentId: who.id,
        methodId,
        amount: effective,
        paidOn,
        externalReference: externalReference || null,
        payerName: payerName || null,
        notes: notes || null,
        allocations,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Paiement enregistré : reçu ${result.data.reference}.`);
    onSaved(result.data);
  }

  return (
    <Dialog open onClose={onClose} title="Enregistrer un paiement" wide>
      <form
        className="space-y-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {student ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-navy">Étudiant</p>
              <p className="rounded-lg bg-surface px-3 py-2 text-sm text-navy">{student.label}</p>
            </div>
          ) : (
            <StudentPicker
              value={who}
              onChange={(v) => {
                setWho(v);
                setSplit({});
              }}
              error={fieldError(error, 'studentId')}
            />
          )}
          <SelectField
            label="Mode de paiement *"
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
            label="Montant reçu (FCFA) *"
            inputMode="numeric"
            value={shownAmount}
            onChange={(e) => setAmount(e.target.value)}
            error={fieldError(error, 'amount')}
          />
          <Field
            label="Date du paiement *"
            type="date"
            value={paidOn}
            max={todayIso()}
            onChange={(e) => setPaidOn(e.target.value)}
            error={fieldError(error, 'paidOn')}
          />
          <Field
            label={method?.requiresReference ? 'Référence *' : 'Référence'}
            value={externalReference}
            onChange={(e) => setExternalReference(e.target.value)}
            error={fieldError(error, 'externalReference')}
            placeholder="N° de chèque, de virement, de transaction…"
          />
          <Field
            label="Versé par"
            value={payerName}
            onChange={(e) => setPayerName(e.target.value)}
            error={fieldError(error, 'payerName')}
            placeholder="Si ce n’est pas l’étudiant (parent, tuteur…)"
          />
        </div>

        {cash && canCash && !session.data && !session.loading && !session.error && (
          <Alert tone="warning">
            Aucune caisse ouverte à votre nom. Ouvrez une session dans{' '}
            <Link href="/finances/caisse" className="font-medium text-primary hover:underline">
              Caisse
            </Link>{' '}
            avant d’encaisser des espèces.
          </Alert>
        )}
        {cash && canCash && session.data && (
          <Alert tone="info">
            Espèces encaissées dans la caisse « {session.data.registerName} ».
          </Alert>
        )}
        {cash && !canCash && (
          <Alert tone="warning">
            Les espèces sont encaissées par un caissier, dans une caisse ouverte à son nom.
          </Alert>
        )}

        {who && (
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-navy">Affectation</legend>
            {finances.loading && !finances.data ? (
              <Loading label="Chargement des factures…" />
            ) : invoices.length === 0 ? (
              <Alert tone="info">
                Aucune facture ouverte : le paiement sera conservé en trop-perçu, à affecter ou à
                rembourser plus tard.
              </Alert>
            ) : (
              <>
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="radio" checked={!manual} onChange={() => setManual(false)} />
                    Automatique : échéances les plus anciennes d’abord
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" checked={manual} onChange={() => setManual(true)} />
                    Choisir les factures
                  </label>
                </div>
                <Table>
                  <THead>
                    <Tr>
                      <Th>Facture</Th>
                      <Th>Objet</Th>
                      <Th>Échéance</Th>
                      <Th align="right">Reste dû</Th>
                      {manual && <Th align="right">Affecté (FCFA)</Th>}
                    </Tr>
                  </THead>
                  <tbody>
                    {invoices.map((i, k) => (
                      <Tr key={i.id}>
                        <Td className="font-medium text-navy">
                          {i.number}
                          {i.thirdPartyName && (
                            <p className="text-xs font-normal text-muted">
                              facturée à {i.thirdPartyName}
                            </p>
                          )}
                        </Td>
                        <Td>{i.label ?? '—'}</Td>
                        <Td>{frDay(i.nextDueDate)}</Td>
                        <Td align="right">
                          <MoneyDisplay amount={i.balance} />
                        </Td>
                        {manual && (
                          <Td align="right">
                            <input
                              aria-label={`Montant affecté à ${i.number}`}
                              inputMode="numeric"
                              className="h-9 w-32 rounded-md border border-line px-2 text-right tabular-nums focus:border-primary focus:outline-none"
                              value={allocationOf(i)}
                              onChange={(e) => setSplit((s) => ({ ...s, [i.id]: e.target.value }))}
                            />
                            {fieldError(error, `allocations.${k}.amount`) && (
                              <p className="text-xs text-danger">
                                {fieldError(error, `allocations.${k}.amount`)}
                              </p>
                            )}
                          </Td>
                        )}
                      </Tr>
                    ))}
                  </tbody>
                </Table>
                {manual ? (
                  <p
                    className={
                      allocated > (effective || 0) ? 'text-sm text-danger' : 'text-sm text-muted'
                    }
                  >
                    Affecté : {formatFcfa(allocated)} sur {formatFcfa(effective || 0)}
                    {allocated < (effective || 0) &&
                      ` — ${formatFcfa((effective || 0) - allocated)} resteront en trop-perçu`}
                    .
                  </p>
                ) : (
                  <p className="text-sm text-muted">
                    Les factures adressées à un tiers payeur ne sont réglées que si vous les
                    choisissez. Ce qui dépasse le reste dû devient un trop-perçu.
                  </p>
                )}
              </>
            )}
          </fieldset>
        )}

        <Field
          label="Observations"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          error={fieldError(error, 'notes')}
        />
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer et établir le reçu
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Paiement : affectations, trop-perçu, remboursements, reçu et annulation. */
export function PaymentView({ id }: { id: string }) {
  const toast = useToast();
  const { data, error, loading, reload, mutate } = useApi<PaymentDetail>(`/payments/${id}`);
  const [dialog, setDialog] = useState<'cancel' | 'allocate' | 'refund' | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const p = data;

  async function receipt() {
    setBusy(true);
    setActionError(null);
    const result = await openReceipt(p.id);
    setBusy(false);
    if (!result.ok) setActionError(result.error);
    else if (!p.hasReceipt) reload();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/finances/paiements"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            <ArrowLeft className="size-4" />
            Paiements
          </Link>
          <h1 className="mt-2 flex flex-wrap items-center gap-3 text-2xl font-semibold text-navy">
            Paiement {p.reference}
            <PaymentStatusBadge status={p.status} />
          </h1>
          <p className="mt-1 text-sm text-muted">
            <Link href={`/etudiants/${p.studentId}`} className="text-primary hover:underline">
              {p.studentName}
            </Link>{' '}
            · {p.matricule} · {frDay(p.paidOn)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.status === 'valid' && (
            <Button variant="secondary" loading={busy} onClick={() => void receipt()}>
              <FileDown className="size-4" />
              Reçu
            </Button>
          )}
          {p.can.allocate && p.credit > 0 && (
            <Button variant="secondary" onClick={() => setDialog('allocate')}>
              <HandCoins className="size-4" />
              Affecter le trop-perçu
            </Button>
          )}
          {p.can.refund && p.credit > 0 && (
            <Button variant="secondary" onClick={() => setDialog('refund')}>
              <Undo2 className="size-4" />
              Rembourser
            </Button>
          )}
          {p.can.cancel && (
            <Button variant="danger" onClick={() => setDialog('cancel')}>
              <Ban className="size-4" />
              Annuler
            </Button>
          )}
        </div>
      </div>

      {actionError && <Alert tone="error">{actionError.message}</Alert>}
      {p.status === 'cancelled' && (
        <Alert tone="warning">
          Annulé le {frDay(p.cancelledAt)}
          {p.cancelledBy ? ` par ${p.cancelledBy}` : ''} : {p.cancelReason}
        </Alert>
      )}
      {p.status === 'valid' && p.credit > 0 && (
        <Alert tone="info">
          Trop-perçu disponible : <b>{formatFcfa(p.credit)}</b>. Il peut être affecté à une autre
          facture ou remboursé.
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Détail">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <Row label="Mode" value={p.methodLabel} />
            <Row label="Canal" value={PAYMENT_CHANNEL_LABELS[p.channel]} />
            <Row label="Référence" value={p.externalReference ?? '—'} />
            <Row label="Versé par" value={p.payerName ?? p.studentName} />
            <Row label="Reçu par" value={p.receivedBy ?? '—'} />
            <Row label="Caisse" value={p.cashRegisterName ?? '—'} />
            <Row label="Saisi le" value={new Date(p.createdAt).toLocaleString('fr-SN')} />
            {p.receiptVerificationUrl && (
              <Row
                label="Vérification"
                value={
                  <a
                    href={p.receiptVerificationUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    Page publique du reçu
                  </a>
                }
              />
            )}
          </dl>
          {p.notes && <p className="mt-3 text-sm text-muted">Observations : {p.notes}</p>}
        </Card>
        <Card title="Montants">
          <dl className="space-y-2 text-sm">
            <Row label="Montant reçu" value={<MoneyDisplay amount={p.amount} />} strong />
            <Row label="Affecté aux factures" value={<MoneyDisplay amount={p.allocatedAmount} />} />
            <Row label="Remboursé ou réservé" value={<MoneyDisplay amount={p.refundedAmount} />} />
            <Row label="Trop-perçu" value={<MoneyDisplay amount={p.credit} />} strong />
          </dl>
        </Card>
      </div>

      <Card
        title="Affectations"
        description="Historique des montants imputés aux factures ; une libération (avoir, annulation) apparaît en négatif."
      >
        {p.allocations.length === 0 ? (
          <p className="text-sm text-muted">Aucune affectation.</p>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Date</Th>
                <Th>Facture</Th>
                <Th>Motif</Th>
                <Th align="right">Montant</Th>
              </Tr>
            </THead>
            <tbody>
              {p.allocations.map((a) => (
                <Tr key={a.id}>
                  <Td>{frDay(a.createdAt)}</Td>
                  <Td>
                    <Link
                      href={`/finances/factures/${a.invoiceId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {a.invoiceNumber ?? 'Facture'}
                    </Link>
                  </Td>
                  <Td>{a.reason ?? '—'}</Td>
                  <Td align="right" className={a.amount < 0 ? 'text-danger' : undefined}>
                    <MoneyDisplay amount={a.amount} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {p.refunds.length > 0 && (
        <Card title="Remboursements">
          <RefundsTable rows={p.refunds} />
        </Card>
      )}

      {dialog === 'cancel' && (
        <CancelPaymentDialog
          payment={p}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            setDialog(null);
            mutate(r);
            toast.success('Paiement annulé.');
          }}
        />
      )}
      {dialog === 'allocate' && (
        <AllocateCreditDialog
          payment={p}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            setDialog(null);
            mutate(r);
            toast.success('Trop-perçu affecté.');
          }}
        />
      )}
      {dialog === 'refund' && (
        <RefundRequestDialog
          payment={p}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            setDialog(null);
            reload();
            toast.success(
              r.status === 'pending'
                ? 'Demande de remboursement enregistrée : à valider par un second responsable.'
                : 'Remboursement enregistré.',
            );
          }}
        />
      )}
    </div>
  );
}

/** Tableau compact des remboursements (fiche paiement). */
export function RefundsTable({ rows }: { rows: RefundDto[] }) {
  return (
    <Table>
      <THead>
        <Tr>
          <Th>Demandé le</Th>
          <Th>Motif</Th>
          <Th>Statut</Th>
          <Th align="right">Montant</Th>
        </Tr>
      </THead>
      <tbody>
        {rows.map((r) => (
          <Tr key={r.id}>
            <Td>
              {frDay(r.requestedAt)}
              {r.requestedBy && <p className="text-xs text-muted">par {r.requestedBy}</p>}
            </Td>
            <Td>{r.reason}</Td>
            <Td>
              <RefundStatusBadge status={r.status} />
            </Td>
            <Td align="right">
              <MoneyDisplay amount={r.amount} />
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

function CancelPaymentDialog({
  payment,
  onClose,
  onDone,
}: {
  payment: PaymentDetail;
  onClose: () => void;
  onDone: (p: PaymentDetail) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<PaymentDetail>(`/payments/${payment.id}/cancel`, {
      method: 'POST',
      body: { reason },
    });
    setBusy(false);
    if (!result.ok) setError(result.error);
    else onDone(result.data);
  }
  return (
    <Dialog open onClose={onClose} title={`Annuler le paiement ${payment.reference}`}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Alert tone="warning">
          Le paiement est conservé et marqué « annulé » ; ses affectations sont retirées des
          factures, le reçu est révoqué
          {payment.cashRegisterName ? ' et une sortie est inscrite dans la caisse' : ''}. Cette
          opération est définitive.
        </Alert>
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
          <Button type="submit" variant="danger" loading={busy}>
            Annuler le paiement
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function AllocateCreditDialog({
  payment,
  onClose,
  onDone,
}: {
  payment: PaymentDetail;
  onClose: () => void;
  onDone: (p: PaymentDetail) => void;
}) {
  const finances = useApi<StudentFinanceDto>(`/students/${payment.studentId}/finances`);
  const invoices = (finances.data?.invoices ?? []).filter(isOpen);
  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const target = invoices.find((i) => i.id === invoiceId);
  const suggested = target ? Math.min(target.balance, payment.credit) : payment.credit;
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<PaymentDetail>(`/payments/${payment.id}/allocations`, {
      method: 'POST',
      body: { invoiceId, amount: amount === '' ? suggested : parseFcfa(amount) },
    });
    setBusy(false);
    if (!result.ok) setError(result.error);
    else onDone(result.data);
  }
  return (
    <Dialog open onClose={onClose} title="Affecter le trop-perçu">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {finances.loading && !finances.data ? (
          <Loading />
        ) : invoices.length === 0 ? (
          <Alert tone="info">L’étudiant n’a aucune facture ouverte.</Alert>
        ) : (
          <>
            <SelectField
              label="Facture *"
              value={invoiceId}
              onChange={(e) => setInvoiceId(e.target.value)}
              error={fieldError(error, 'invoiceId')}
            >
              <option value="">Choisir…</option>
              {invoices.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.number} — reste dû {formatFcfa(i.balance)}
                </option>
              ))}
            </SelectField>
            <Field
              label="Montant (FCFA) *"
              inputMode="numeric"
              value={amount === '' ? String(suggested) : amount}
              onChange={(e) => setAmount(e.target.value)}
              error={fieldError(error, 'amount')}
              hint={`Trop-perçu disponible : ${formatFcfa(payment.credit)}.`}
            />
          </>
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button type="submit" loading={busy} disabled={!invoiceId}>
            Affecter
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function RefundRequestDialog({
  payment,
  onClose,
  onDone,
}: {
  payment: PaymentDetail;
  onClose: () => void;
  onDone: (r: RefundDto) => void;
}) {
  const [amount, setAmount] = useState(String(payment.credit));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<RefundDto>('/refunds', {
      method: 'POST',
      body: { paymentId: payment.id, amount: parseFcfa(amount), reason },
    });
    setBusy(false);
    if (!result.ok) setError(result.error);
    else onDone(result.data);
  }
  return (
    <Dialog open onClose={onClose} title="Demander un remboursement">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm text-muted">
          Le montant est réservé sur le trop-perçu dès la demande. Un second responsable valide,
          puis le remboursement est versé.
        </p>
        <Field
          label="Montant (FCFA) *"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={fieldError(error, 'amount')}
          hint={`Au plus le trop-perçu : ${formatFcfa(payment.credit)}.`}
        />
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
          <Button type="submit" loading={busy}>
            Enregistrer la demande
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function Row({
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
      <dd className={strong ? 'text-right font-semibold text-navy' : 'text-right text-navy'}>
        {value}
      </dd>
    </div>
  );
}
