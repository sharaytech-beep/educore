'use client';

import {
  PAYMENT_DECLARATION_STATUS_LABELS,
  type DeclarableMethodDto,
  type InvoiceDetail,
  type PaginatedResult,
  type PaymentDeclarationDto,
  type PaymentDeclarationStatus,
} from '@educore/validation';
import { FileText, ImageIcon, Search, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay, MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { Pagination } from '@/components/ui/pagination';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDay, parseFcfa } from './shared';

/**
 * Paiements Mobile Money déclarés avec capture d'écran (D-91), en attendant les paiements en ligne :
 * l'étudiant paie au numéro de l'établissement puis déclare le transfert ; le service financier vérifie la capture.
 */

const TONES: Record<PaymentDeclarationStatus, 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export function DeclarationStatusBadge({ status }: { status: PaymentDeclarationStatus }) {
  return <Badge tone={TONES[status]}>{PAYMENT_DECLARATION_STATUS_LABELS[status]}</Badge>;
}

const proofUrl = (id: string) => `/api/v1/payment-declarations/${id}/proof`;
const today = () => new Date().toISOString().slice(0, 10);

/** Formulaire de l'étudiant ou du tuteur : mode, consignes de l'établissement, montant, référence, capture. */
export function DeclarePaymentDialog({
  invoice,
  onClose,
  onSaved,
}: {
  invoice: InvoiceDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const methods = useApi<DeclarableMethodDto[]>('/payment-declarations/methods');
  const [methodId, setMethodId] = useState('');
  const [amount, setAmount] = useState(String(invoice.balance));
  const [paidOn, setPaidOn] = useState(today());
  const [reference, setReference] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const list = methods.data ?? [];
  const chosen = list.find((m) => m.id === methodId) ?? list[0] ?? null;

  async function submit() {
    if (!chosen) return;
    if (!file) {
      setError({
        status: 400,
        code: 'FILE_REQUIRED',
        message: 'Joignez la capture d’écran du transfert.',
      });
      return;
    }
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append('methodId', chosen.id);
    form.append('amount', String(parseFcfa(amount)));
    form.append('paidOn', paidOn);
    form.append('transactionReference', reference);
    if (phone) form.append('payerPhone', phone);
    if (note) form.append('note', note);
    form.append('file', file);
    const result = await apiForm(`/invoices/${invoice.id}/payment-declarations`, form);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Paiement déclaré : le service financier va le vérifier.');
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Déclarer un paiement Mobile Money" wide>
      {methods.loading && !methods.data ? (
        <Loading />
      ) : list.length === 0 ? (
        <Alert tone="info">
          L’établissement n’accepte pas encore de paiement Mobile Money déclaré.
        </Alert>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <fieldset disabled={busy} className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {list.map((m) => (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                    chosen?.id === m.id
                      ? 'border-primary bg-primary-light text-navy'
                      : 'border-line'
                  }`}
                >
                  <input
                    type="radio"
                    className="accent-primary"
                    checked={chosen?.id === m.id}
                    onChange={() => setMethodId(m.id)}
                  />
                  {m.label}
                </label>
              ))}
            </div>
            <Alert tone="info">
              <p className="font-medium">1. Payez d’abord avec {chosen?.label}.</p>
              <p>
                {chosen?.instructions ??
                  'Demandez au service financier le numéro auquel envoyer le paiement.'}
              </p>
              <p className="mt-1 font-medium">
                2. Déclarez ensuite le paiement ici avec la capture d’écran de la confirmation.
              </p>
            </Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Montant payé (FCFA) *"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                error={fieldError(error, 'amount')}
                hint={`Reste dû : ${invoice.balance.toLocaleString('fr-SN')} FCFA.`}
              />
              <Field
                label="Date du paiement *"
                type="date"
                max={today()}
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
                error={fieldError(error, 'paidOn')}
              />
              <Field
                label="Référence de la transaction *"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                error={fieldError(error, 'transactionReference')}
                hint="Le numéro indiqué dans le SMS ou l’application de confirmation."
              />
              <Field
                label="Numéro qui a payé"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                error={fieldError(error, 'payerPhone')}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="proof" className="block text-sm font-medium text-navy">
                Capture d’écran de la confirmation *
              </label>
              <input
                id="proof"
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-primary-light file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
              />
              <p className="text-sm text-muted">Image (PNG, JPEG, WebP) ou PDF, 10 Mo au plus.</p>
            </div>
            <Field label="Commentaire" value={note} onChange={(e) => setNote(e.target.value)} />
          </fieldset>
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" loading={busy} disabled={!chosen}>
              Déclarer le paiement
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** Déclarations d'une facture (fiche facture) : état, motif de refus ; vérification par le service financier. */
export function InvoiceDeclarations({
  invoiceId,
  onChanged,
}: {
  invoiceId: string;
  onChanged: () => void;
}) {
  const { data, reload } = useApi<PaginatedResult<PaymentDeclarationDto>>(
    `/payment-declarations?invoiceId=${invoiceId}&pageSize=50`,
  );
  const [reviewing, setReviewing] = useState<PaymentDeclarationDto | null>(null);
  if (!data || data.data.length === 0) return null;
  return (
    <Card title="Paiements Mobile Money déclarés">
      <DeclarationsTable rows={data.data} onReview={setReviewing} showStudent={false} />
      {reviewing && (
        <ReviewDialog
          declaration={reviewing}
          onClose={() => setReviewing(null)}
          onDone={() => {
            setReviewing(null);
            reload();
            onChanged();
          }}
        />
      )}
    </Card>
  );
}

function DeclarationsTable({
  rows,
  onReview,
  showStudent,
}: {
  rows: PaymentDeclarationDto[];
  onReview: (d: PaymentDeclarationDto) => void;
  showStudent: boolean;
}) {
  return (
    <Table>
      <THead>
        <tr>
          <Th>Déclaré le</Th>
          {showStudent && <Th>Étudiant</Th>}
          <Th>Facture</Th>
          <Th>Mode et transaction</Th>
          <Th align="right">Montant</Th>
          <Th>État</Th>
          <Th />
        </tr>
      </THead>
      <tbody>
        {rows.map((d) => (
          <Tr key={d.id}>
            <Td>
              <DateDisplay value={d.createdAt} withTime />
              <p className="text-xs text-muted">payé le {frDay(d.paidOn)}</p>
            </Td>
            {showStudent && (
              <Td>
                <span className="font-medium text-navy">{d.student.name}</span>
                <p className="text-xs text-muted">{d.student.matricule ?? '—'}</p>
              </Td>
            )}
            <Td>
              <Link
                href={`/finances/factures/${d.invoice.id}`}
                className="text-primary hover:underline"
              >
                {d.invoice.number ?? 'Facture'}
              </Link>
            </Td>
            <Td>
              {d.method.label}
              <p className="font-mono text-xs text-muted">{d.transactionReference}</p>
            </Td>
            <Td align="right">
              <MoneyDisplay amount={d.amount} />
            </Td>
            <Td>
              <DeclarationStatusBadge status={d.status} />
              {d.rejectReason && (
                <p className="mt-1 max-w-xs text-xs text-danger">{d.rejectReason}</p>
              )}
              {d.payment && (
                <p className="mt-1 text-xs">
                  Reçu{' '}
                  <Link
                    href={`/finances/paiements/${d.payment.id}`}
                    className="text-primary hover:underline"
                  >
                    {d.payment.reference}
                  </Link>
                </p>
              )}
            </Td>
            <Td align="right">
              <Button
                variant={d.can.review ? 'primary' : 'subtle'}
                size="sm"
                onClick={() => onReview(d)}
              >
                {d.can.review ? 'Vérifier' : 'Voir'}
              </Button>
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/** File du service financier : déclarations à vérifier d'abord, puis l'historique. */
export function DeclarationsQueue() {
  const [status, setStatus] = useState<string>('pending');
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [reviewing, setReviewing] = useState<PaymentDeclarationDto | null>(null);
  const params = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (status) params.set('status', status);
  if (search) params.set('q', search);
  const { data, error, loading, reload } = useApi<
    PaginatedResult<PaymentDeclarationDto> & { pending: number | null }
  >(`/payment-declarations?${params.toString()}`);

  return (
    <Card
      title="Paiements Mobile Money déclarés"
      description={
        data?.pending
          ? `${data.pending} déclaration(s) à vérifier. Comparez chaque capture avec le relevé du compte marchand avant de valider.`
          : 'Les étudiants déclarent ici leurs paiements Wave, Orange Money ou Free Money avec la capture d’écran.'
      }
    >
      <form
        className="mb-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q.trim());
        }}
      >
        <div className="w-full sm:w-72">
          <Field
            label="Rechercher"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Étudiant, matricule, transaction"
            leading={<Search className="size-4" />}
          />
        </div>
        <FilterSelect
          label="État"
          value={status}
          onChange={(v) => {
            setPage(1);
            setStatus(v);
          }}
        >
          <option value="pending">À vérifier</option>
          <option value="approved">Validés</option>
          <option value="rejected">Refusés</option>
          <option value="">Tous</option>
        </FilterSelect>
      </form>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data && data.data.length === 0 ? (
        <EmptyState title="Aucune déclaration" icon={<Smartphone className="size-5" />}>
          {status === 'pending'
            ? 'Rien à vérifier pour le moment.'
            : 'Aucune déclaration ne correspond.'}
        </EmptyState>
      ) : data ? (
        <div className="space-y-4">
          <DeclarationsTable rows={data.data} onReview={setReviewing} showStudent />
          <Pagination meta={data.meta} onPage={setPage} unit="déclaration(s)" />
        </div>
      ) : null}
      {reviewing && (
        <ReviewDialog
          declaration={reviewing}
          onClose={() => setReviewing(null)}
          onDone={() => {
            setReviewing(null);
            reload();
          }}
        />
      )}
    </Card>
  );
}

/** Capture et détail ; validation (montant corrigeable) ou refus motivé. */
function ReviewDialog({
  declaration: d,
  onClose,
  onDone,
}: {
  declaration: PaymentDeclarationDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<'view' | 'reject'>('view');
  const [amount, setAmount] = useState(String(d.amount));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const toast = useToast();
  const isImage = d.proofMimeType.startsWith('image/');

  async function approve() {
    setBusy(true);
    setError(null);
    const value = parseFcfa(amount);
    const result = await apiFetch<PaymentDeclarationDto>(`/payment-declarations/${d.id}/approve`, {
      body: value === d.amount ? {} : { amount: value },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Paiement enregistré, reçu ${result.data.payment?.reference ?? ''}.`);
    onDone();
  }

  async function reject() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/payment-declarations/${d.id}/reject`, { body: { reason } });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Déclaration refusée : l’étudiant est prévenu.');
    onDone();
  }

  return (
    <Dialog open onClose={onClose} title={`Paiement ${d.method.label} de ${d.student.name}`} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <a
          href={proofUrl(d.id)}
          target="_blank"
          rel="noopener"
          className="flex min-h-48 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface"
          title="Ouvrir la capture dans un nouvel onglet"
        >
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- fichier protégé servi par l'API
            <img
              src={proofUrl(d.id)}
              alt="Capture d’écran du paiement"
              className="max-h-96 w-full object-contain"
            />
          ) : (
            <span className="flex flex-col items-center gap-2 p-6 text-sm text-primary">
              <FileText className="size-8" />
              Ouvrir le justificatif PDF
            </span>
          )}
        </a>
        <dl className="space-y-2 text-sm">
          <Item label="État">
            <DeclarationStatusBadge status={d.status} />
          </Item>
          <Item label="Montant déclaré">
            <MoneyDisplay amount={d.amount} />
          </Item>
          <Item label="Reste dû de la facture">
            <MoneyDisplay amount={d.invoice.balance} />
          </Item>
          <Item label="Payé le">{frDay(d.paidOn)}</Item>
          <Item label="Transaction">
            <span className="font-mono">{d.transactionReference}</span>
          </Item>
          {d.payerPhone && <Item label="Numéro payeur">{d.payerPhone}</Item>}
          {d.note && <Item label="Commentaire">{d.note}</Item>}
          {d.createdBy && <Item label="Déclaré par">{d.createdBy}</Item>}
          {d.reviewedAt && (
            <Item label="Traité le">
              <DateDisplay value={d.reviewedAt} withTime />
              {d.reviewedBy && ` par ${d.reviewedBy}`}
            </Item>
          )}
          {d.rejectReason && <Item label="Motif du refus">{d.rejectReason}</Item>}
        </dl>
      </div>

      {d.can.review && mode === 'view' && (
        <div className="space-y-3 border-t border-line pt-4">
          <Alert tone="warning">
            <ImageIcon className="mr-1 inline size-4" />
            Vérifiez sur le compte marchand que la transaction {d.transactionReference} a bien été
            reçue avant de valider : le reçu sera émis à l’étudiant.
          </Alert>
          <div className="w-64">
            <Field
              label="Montant reçu (FCFA)"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              error={fieldError(error, 'amount')}
              hint="À corriger si la capture montre un autre montant."
            />
          </div>
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setMode('reject')} disabled={busy}>
              Refuser
            </Button>
            <Button loading={busy} onClick={() => void approve()}>
              Valider et émettre le reçu
            </Button>
          </div>
        </div>
      )}

      {d.can.review && mode === 'reject' && (
        <form
          className="space-y-3 border-t border-line pt-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void reject();
          }}
        >
          <Field
            label="Motif du refus *"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={fieldError(error, 'reason')}
            hint="L’étudiant le verra et sera prévenu. Ex. transaction introuvable sur le compte marchand."
          />
          {error && !error.details && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setMode('view')}
              disabled={busy}
            >
              Retour
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              Refuser la déclaration
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right text-navy">{children}</dd>
    </div>
  );
}
