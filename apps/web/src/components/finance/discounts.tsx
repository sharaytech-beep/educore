'use client';

import {
  DISCOUNT_KINDS,
  DISCOUNT_KIND_LABELS,
  DISCOUNT_STATUSES,
  DISCOUNT_STATUS_LABELS,
  type DiscountDto,
  type DiscountKind,
  type InvoiceDetail,
  type ThirdPartyDto,
} from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { BadgePercent, Check, Paperclip, X } from 'lucide-react';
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
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { DiscountStatusBadge, frDay, parseFcfa } from './shared';

const describe = (d: DiscountDto) =>
  `${DISCOUNT_KIND_LABELS[d.kind]}${d.mode === 'percent' ? ` ${String(d.rate).replace('.', ',')} %` : ''}${
    d.feeTypeName ? ` sur ${d.feeTypeName.toLowerCase()}` : ''
  }`;

/** Validation, refus ou annulation d'une demande de remise. */
function DecisionDialog({
  discount,
  action,
  onClose,
  onDone,
}: {
  discount: DiscountDto;
  action: 'approve' | 'reject' | 'cancel';
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const titles = {
    approve: 'Valider la remise',
    reject: 'Refuser la remise',
    cancel: 'Annuler la demande',
  } as const;
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/discounts/${discount.id}/${action}`, {
      method: 'POST',
      body: { note: note || null },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(
      action === 'approve'
        ? 'Remise validée et appliquée à la facture.'
        : action === 'reject'
          ? 'Remise refusée.'
          : 'Demande annulée.',
    );
    onDone();
  }
  return (
    <Dialog open onClose={onClose} title={titles[action]}>
      <div className="space-y-4">
        <div className="rounded-lg bg-surface p-3 text-sm text-navy">
          <p className="font-medium">
            {describe(discount)} — <MoneyDisplay amount={discount.amount} />
          </p>
          <p className="text-muted">
            {discount.studentName} · facture {discount.invoiceNumber ?? 'en brouillon'}
          </p>
          <p className="mt-2">Justification : {discount.justification}</p>
        </div>
        {action === 'approve' && (
          <Alert tone="info">
            La remise sera appliquée aussitôt : avoir sur la facture émise (ou ligne de remise sur
            un brouillon)
            {discount.kind === 'sponsorship' ? ', et facture adressée au tiers payeur' : ''}.
          </Alert>
        )}
        <Field
          label={action === 'approve' ? 'Commentaire' : 'Motif *'}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={fieldError(error, 'note')}
        />
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button
            type="button"
            variant={action === 'approve' ? 'primary' : 'danger'}
            loading={busy}
            onClick={() => void submit()}
          >
            {action === 'approve'
              ? 'Valider'
              : action === 'reject'
                ? 'Refuser'
                : 'Annuler la demande'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function DiscountActions({ discount, onDone }: { discount: DiscountDto; onDone: () => void }) {
  const [action, setAction] = useState<'approve' | 'reject' | 'cancel' | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {discount.hasFile && (
        <Button
          size="sm"
          variant="subtle"
          aria-label="Voir le justificatif"
          onClick={async () => {
            const r = await openPdf(`/discounts/${discount.id}/file`);
            setFileError(r.ok ? null : r.error.message);
          }}
        >
          <Paperclip className="size-3.5" />
        </Button>
      )}
      {discount.can.approve && (
        <>
          <Button size="sm" onClick={() => setAction('approve')}>
            <Check className="size-3.5" />
            Valider
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setAction('reject')}>
            <X className="size-3.5" />
            Refuser
          </Button>
        </>
      )}
      {discount.can.cancel && !discount.can.approve && (
        <Button size="sm" variant="secondary" onClick={() => setAction('cancel')}>
          Annuler
        </Button>
      )}
      {fileError && <span className="text-xs text-danger">{fileError}</span>}
      {action && (
        <DecisionDialog
          discount={discount}
          action={action}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            onDone();
          }}
        />
      )}
    </div>
  );
}

/** Remises d'une facture ou d'un étudiant (tableau compact). */
export function DiscountsTable({
  rows,
  onChanged,
}: {
  rows: DiscountDto[];
  onChanged: () => void;
}) {
  return (
    <Table>
      <THead>
        <Tr>
          <Th>Remise</Th>
          <Th>Demandée</Th>
          <Th align="right">Montant</Th>
          <Th>Statut</Th>
          <Th />
        </Tr>
      </THead>
      <tbody>
        {rows.map((d) => (
          <Tr key={d.id}>
            <Td>
              <p className="text-navy">{describe(d)}</p>
              <p className="text-xs text-muted">
                {d.label}
                {d.thirdPartyName ? ` · ${d.thirdPartyName}` : ''}
              </p>
            </Td>
            <Td>
              <p>{frDay(d.requestedAt)}</p>
              <p className="text-xs text-muted">{d.requestedBy}</p>
            </Td>
            <Td align="right">
              <MoneyDisplay amount={d.amount} />
            </Td>
            <Td>
              <DiscountStatusBadge status={d.status} />
              {d.decisionNote && <p className="mt-1 text-xs text-muted">{d.decisionNote}</p>}
            </Td>
            <Td>
              <DiscountActions discount={d} onDone={onChanged} />
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/** Demande de remise sur une facture : type, montant ou pourcentage, justificatif (pièce jointe facultative). */
export function DiscountRequestDialog({
  invoice,
  threshold,
  onClose,
  onSaved,
}: {
  invoice: InvoiceDetail;
  threshold: number | null;
  onClose: () => void;
  onSaved: (d: DiscountDto) => void;
}) {
  const thirdParties = (useApi<ThirdPartyDto[]>('/finance/third-parties').data ?? []).filter(
    (t) => !t.archived,
  );
  const feeTypes = [
    ...new Map(
      invoice.lines
        .filter((l) => l.kind === 'fee' && l.feeTypeId)
        .map((l) => [l.feeTypeId!, l.feeTypeName ?? l.label]),
    ),
  ];
  const [kind, setKind] = useState<DiscountKind>('scholarship');
  const [mode, setMode] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState('');
  const [feeTypeId, setFeeTypeId] = useState('');
  const [thirdPartyId, setThirdPartyId] = useState('');
  const [label, setLabel] = useState('');
  const [justification, setJustification] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const base = invoice.lines
    .filter((l) => l.kind === 'fee' && (!feeTypeId || l.feeTypeId === feeTypeId))
    .reduce((s, l) => s + l.amount, 0);
  const rate = Number(value.replace(',', '.'));
  const estimate =
    mode === 'percent'
      ? Number.isFinite(rate)
        ? Math.floor((base * Math.round(rate * 100)) / 10_000)
        : 0
      : parseFcfa(value) || 0;

  async function submit() {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set('invoiceId', invoice.id);
    form.set('kind', kind);
    form.set('mode', mode);
    if (mode === 'percent') form.set('rate', value.replace(',', '.'));
    else form.set('amount', String(parseFcfa(value)));
    if (feeTypeId) form.set('feeTypeId', feeTypeId);
    if (kind === 'sponsorship' && thirdPartyId) form.set('thirdPartyId', thirdPartyId);
    if (label) form.set('label', label);
    form.set('justification', justification);
    if (file) form.set('file', file);
    const result = await apiForm<DiscountDto>('/discounts', form);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  return (
    <Dialog open onClose={onClose} title={`Remise sur ${invoice.number ?? 'le brouillon'}`} wide>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Type *"
            value={kind}
            onChange={(e) => setKind(e.target.value as DiscountKind)}
          >
            {DISCOUNT_KINDS.map((k) => (
              <option key={k} value={k}>
                {DISCOUNT_KIND_LABELS[k]}
              </option>
            ))}
          </SelectField>
          {kind === 'sponsorship' ? (
            <SelectField
              label="Tiers payeur *"
              value={thirdPartyId}
              onChange={(e) => setThirdPartyId(e.target.value)}
              error={fieldError(error, 'thirdPartyId')}
            >
              <option value="">Choisir…</option>
              {thirdParties.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </SelectField>
          ) : (
            <Field
              label="Intitulé"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex. Bourse d’excellence"
              error={fieldError(error, 'label')}
            />
          )}
          <SelectField
            label="Frais visés"
            value={feeTypeId}
            onChange={(e) => setFeeTypeId(e.target.value)}
          >
            <option value="">Toute la facture</option>
            {feeTypes.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
          <div className="grid grid-cols-[auto_1fr] items-end gap-2">
            <SelectField
              label="Calcul"
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option value="percent">%</option>
              <option value="amount">FCFA</option>
            </SelectField>
            <Field
              label={mode === 'percent' ? 'Pourcentage *' : 'Montant *'}
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              error={fieldError(error, mode === 'percent' ? 'rate' : 'amount')}
            />
          </div>
        </div>
        <Field
          label="Justification *"
          value={justification}
          onChange={(e) => setJustification(e.target.value)}
          error={fieldError(error, 'justification')}
          placeholder="Décision, convention, situation de l’étudiant…"
        />
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-navy" htmlFor="discount-file">
            Justificatif (PDF ou image, facultatif)
          </label>
          <input
            id="discount-file"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-primary-light file:px-3 file:py-1.5 file:text-primary"
          />
        </div>
        <Alert tone={threshold !== null && estimate >= threshold ? 'warning' : 'info'}>
          Montant estimé : <b>{formatFcfa(estimate)}</b>.{' '}
          {threshold === null
            ? ''
            : estimate >= threshold
              ? `Au-delà du seuil de ${formatFcfa(threshold)} : un second responsable devra la valider.`
              : 'Sous le seuil de validation : elle sera appliquée dès l’enregistrement.'}
        </Alert>
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer la remise
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Toutes les remises : file des demandes à valider, historique. */
export function DiscountsList() {
  const [status, setStatus] = useState('pending');
  const [kind, setKind] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const columns: DataColumn<DiscountDto>[] = [
    {
      key: 'student',
      header: 'Étudiant',
      render: (d) => (
        <div>
          <p className="text-navy">{d.studentName}</p>
          <Link
            href={`/finances/factures/${d.invoiceId}`}
            className="text-xs text-primary hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            Facture {d.invoiceNumber ?? 'en brouillon'}
          </Link>
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Remise',
      render: (d) => (
        <div>
          <p className="text-navy">{describe(d)}</p>
          <p className="text-xs text-muted">{d.justification}</p>
        </div>
      ),
    },
    {
      key: 'requested',
      header: 'Demandée',
      sortKey: 'createdAt',
      render: (d) => (
        <div>
          <p>{frDay(d.requestedAt)}</p>
          <p className="text-xs text-muted">{d.requestedBy}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Montant',
      sortKey: 'amount',
      align: 'right',
      render: (d) => <MoneyDisplay amount={d.amount} />,
    },
    { key: 'status', header: 'Statut', render: (d) => <DiscountStatusBadge status={d.status} /> },
    {
      key: 'actions',
      header: '',
      render: (d) => <DiscountActions discount={d} onDone={() => setReloadKey((k) => k + 1)} />,
    },
  ];
  return (
    <DataTable<DiscountDto>
      endpoint="/discounts"
      params={{ status: status || undefined, kind: kind || undefined }}
      columns={columns}
      unit="remise(s)"
      defaultSort="-createdAt"
      reloadKey={reloadKey}
      searchPlaceholder="Étudiant, matricule, intitulé…"
      filters={
        <>
          <FilterSelect label="Statut" value={status} onChange={setStatus}>
            <option value="">Tous les statuts</option>
            {DISCOUNT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {DISCOUNT_STATUS_LABELS[s]}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Type" value={kind} onChange={setKind}>
            <option value="">Tous les types</option>
            {DISCOUNT_KINDS.map((k) => (
              <option key={k} value={k}>
                {DISCOUNT_KIND_LABELS[k]}
              </option>
            ))}
          </FilterSelect>
        </>
      }
      empty={{
        icon: <BadgePercent className="size-5" />,
        title: status === 'pending' ? 'Aucune remise en attente' : 'Aucune remise',
        description:
          'Une remise (bourse, réduction, exonération, prise en charge) se demande depuis la facture concernée.',
      }}
    />
  );
}
