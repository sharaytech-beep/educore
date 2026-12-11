'use client';

import {
  INVOICE_KINDS,
  INVOICE_KIND_LABELS,
  INVOICE_STATUSES,
  INVOICE_STATUS_LABELS,
  type FeeTypeDto,
  type InvoiceDetail,
  type InvoiceDto,
  type PaginatedResult,
  type StudentListItem,
  type ThirdPartyDto,
} from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { SelectField } from '@/components/ui/select';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { InvoiceStatusBadge, frDay, parseFcfa } from './shared';

/** Liste des factures et avoirs : filtres, recherche, export, création manuelle. */
export function InvoicesList() {
  const router = useRouter();
  const canCreate = useCan('finance.invoice.create');
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [creating, setCreating] = useState(false);
  const params = { status: status || undefined, kind: kind || undefined };
  const query = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => !!e[1]),
  ).toString();
  const columns: DataColumn<InvoiceDto>[] = [
    {
      key: 'number',
      header: 'Numéro',
      sortKey: 'number',
      render: (r) => (
        <span className="font-medium text-navy">
          {r.number ?? <span className="text-muted">Brouillon</span>}
          {r.kind === 'credit_note' && (
            <span className="ml-1.5 text-xs font-normal text-muted">avoir</span>
          )}
        </span>
      ),
    },
    { key: 'date', header: 'Date', sortKey: 'issueDate', render: (r) => frDay(r.issueDate) },
    {
      key: 'student',
      header: 'Étudiant',
      render: (r) => (
        <div>
          <p className="text-navy">{r.studentName}</p>
          <p className="text-xs text-muted">
            {r.matricule}
            {r.thirdPartyName ? ` · payé par ${r.thirdPartyName}` : ''}
          </p>
        </div>
      ),
    },
    { key: 'label', header: 'Objet', render: (r) => r.label ?? '—' },
    {
      key: 'total',
      header: 'Total',
      sortKey: 'total',
      align: 'right',
      render: (r) => <MoneyDisplay amount={r.total} />,
    },
    {
      key: 'balance',
      header: 'Reste dû',
      align: 'right',
      render: (r) => (r.kind === 'invoice' ? <MoneyDisplay amount={r.balance} /> : '—'),
    },
    { key: 'due', header: 'Prochaine échéance', render: (r) => frDay(r.nextDueDate) },
    { key: 'status', header: 'Statut', render: (r) => <InvoiceStatusBadge status={r.status} /> },
  ];
  return (
    <>
      <DataTable<InvoiceDto>
        endpoint="/invoices"
        params={params}
        columns={columns}
        unit="document(s)"
        defaultSort="-createdAt"
        searchPlaceholder="Numéro, étudiant, matricule, objet…"
        exportPath={canCreate ? `/invoices/export${query ? `?${query}` : ''}` : undefined}
        pdfExportPath={canCreate ? `/invoices/export.pdf${query ? `?${query}` : ''}` : undefined}
        onRowClick={(r) => router.push(`/finances/factures/${r.id}`)}
        filters={
          <>
            <FilterSelect label="Statut" value={status} onChange={setStatus}>
              <option value="">Tous les statuts</option>
              {INVOICE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {INVOICE_STATUS_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Type" value={kind} onChange={setKind}>
              <option value="">Factures et avoirs</option>
              {INVOICE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {INVOICE_KIND_LABELS[k]}s
                </option>
              ))}
            </FilterSelect>
          </>
        }
        actions={
          canCreate && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              Nouvelle facture
            </Button>
          )
        }
        empty={{
          icon: <FileText className="size-5" />,
          title: 'Aucune facture',
          description:
            'Les factures sont établies automatiquement à l’inscription selon les grilles tarifaires, ou saisies à la main.',
        }}
      />
      {creating && (
        <InvoiceEditor
          onClose={() => setCreating(false)}
          onSaved={(inv) => router.push(`/finances/factures/${inv.id}`)}
        />
      )}
    </>
  );
}

/** Recherche d'un étudiant par nom ou matricule. */
export function StudentPicker({
  value,
  onChange,
  error,
}: {
  value: { id: string; label: string } | null;
  onChange: (v: { id: string; label: string } | null) => void;
  error?: string;
}) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const results =
    useApi<PaginatedResult<StudentListItem>>(
      !value && debounced.length >= 2
        ? `/students?pageSize=8&q=${encodeURIComponent(debounced)}`
        : null,
    ).data?.data ?? [];
  if (value) {
    return (
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-navy">Étudiant *</p>
        <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
          <span className="text-navy">{value.label}</span>
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => onChange(null)}
          >
            Changer
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <Field
        label="Étudiant *"
        placeholder="Nom ou matricule (2 caractères au moins)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        error={error}
      />
      {results.length > 0 && (
        <ul className="max-h-48 overflow-y-auto rounded-lg border border-line bg-white text-sm shadow-card">
          {results.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left hover:bg-surface"
                onClick={() =>
                  onChange({
                    id: s.id,
                    label: `${s.lastName.toUpperCase()} ${s.firstName} — ${s.matricule}`,
                  })
                }
              >
                {s.lastName.toUpperCase()} {s.firstName}{' '}
                <span className="text-muted">· {s.matricule}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface LineForm {
  feeTypeId: string;
  label: string;
  quantity: string;
  unitAmount: string;
}
interface InstallmentForm {
  label: string;
  dueDate: string;
  amount: string;
}

/** Saisie ou modification d'une facture manuelle (brouillon), émission possible à l'enregistrement. */
export function InvoiceEditor({
  invoice,
  student,
  onClose,
  onSaved,
}: {
  invoice?: InvoiceDetail;
  student?: { id: string; label: string };
  onClose: () => void;
  onSaved: (invoice: InvoiceDetail) => void;
}) {
  const feeTypes = (useApi<FeeTypeDto[]>('/finance/fee-types').data ?? []).filter(
    (t) => !t.archived,
  );
  const thirdParties = (useApi<ThirdPartyDto[]>('/finance/third-parties').data ?? []).filter(
    (t) => !t.archived,
  );
  const [who, setWho] = useState<{ id: string; label: string } | null>(
    invoice
      ? { id: invoice.studentId, label: `${invoice.studentName} — ${invoice.matricule}` }
      : (student ?? null),
  );
  const [thirdPartyId, setThirdPartyId] = useState(invoice?.thirdPartyId ?? '');
  const [label, setLabel] = useState(invoice?.label ?? '');
  const [notes, setNotes] = useState(invoice?.notes ?? '');
  const [lines, setLines] = useState<LineForm[]>(
    invoice
      ? invoice.lines
          .filter((l) => l.kind === 'fee')
          .map((l) => ({
            feeTypeId: l.feeTypeId ?? '',
            label: l.label,
            quantity: String(l.quantity),
            unitAmount: String(l.unitAmount),
          }))
      : [{ feeTypeId: '', label: '', quantity: '1', unitAmount: '' }],
  );
  const [custom, setCustom] = useState(invoice ? invoice.installments.length > 1 : false);
  const [installments, setInstallments] = useState<InstallmentForm[]>(
    invoice
      ? invoice.installments.map((i) => ({
          label: i.label,
          dueDate: i.dueDate,
          amount: String(i.amount),
        }))
      : [],
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<'save' | 'issue' | null>(null);

  const total = lines.reduce((s, l) => {
    const q = Number(l.quantity) || 0;
    const u = parseFcfa(l.unitAmount);
    return s + (Number.isNaN(u) ? 0 : q * u);
  }, 0);
  const scheduled = installments.reduce((s, i) => s + (parseFcfa(i.amount) || 0), 0);
  const setLine = (k: number, patch: Partial<LineForm>) =>
    setLines((ls) => ls.map((l, i) => (i === k ? { ...l, ...patch } : l)));
  const setInst = (k: number, patch: Partial<InstallmentForm>) =>
    setInstallments((ls) => ls.map((l, i) => (i === k ? { ...l, ...patch } : l)));

  async function save(issue: boolean) {
    if (!who) {
      setError({ status: 400, code: 'VALIDATION', message: 'Choisissez l’étudiant.' });
      return;
    }
    setBusy(issue ? 'issue' : 'save');
    setError(null);
    const body = {
      ...(invoice ? {} : { studentId: who.id, issue }),
      thirdPartyId: thirdPartyId || null,
      label: label || null,
      notes: notes || null,
      lines: lines.map((l) => ({
        feeTypeId: l.feeTypeId || null,
        label: l.label,
        quantity: Number(l.quantity) || 1,
        unitAmount: parseFcfa(l.unitAmount),
      })),
      installments: custom
        ? installments.map((i) => ({
            label: i.label || null,
            dueDate: i.dueDate,
            amount: parseFcfa(i.amount),
          }))
        : undefined,
    };
    const result = await apiFetch<InvoiceDetail>(
      invoice ? `/invoices/${invoice.id}` : '/invoices',
      {
        method: invoice ? 'PUT' : 'POST',
        body,
      },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={invoice ? 'Modifier le brouillon' : 'Nouvelle facture'}
      wide
    >
      <form
        className="space-y-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {invoice || student ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-navy">Étudiant</p>
              <p className="rounded-lg bg-surface px-3 py-2 text-sm text-navy">{who?.label}</p>
            </div>
          ) : (
            <StudentPicker value={who} onChange={setWho} error={fieldError(error, 'studentId')} />
          )}
          <SelectField
            label="Facturé à"
            value={thirdPartyId}
            onChange={(e) => setThirdPartyId(e.target.value)}
            error={fieldError(error, 'thirdPartyId')}
          >
            <option value="">L’étudiant</option>
            {thirdParties.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </SelectField>
          <Field
            label="Objet"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            error={fieldError(error, 'label')}
            placeholder="Ex. Frais de stage 2026"
          />
          <Field
            label="Observations"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            error={fieldError(error, 'notes')}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-navy">Lignes</legend>
          {lines.map((l, k) => (
            <div key={k} className="grid items-end gap-2 sm:grid-cols-[1.2fr_1.6fr_0.6fr_1fr_auto]">
              <SelectField
                label="Type de frais"
                value={l.feeTypeId}
                onChange={(e) => {
                  const t = feeTypes.find((x) => x.id === e.target.value);
                  setLine(k, { feeTypeId: e.target.value, label: l.label || t?.name || '' });
                }}
              >
                <option value="">—</option>
                {feeTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </SelectField>
              <Field
                label="Désignation *"
                value={l.label}
                onChange={(e) => setLine(k, { label: e.target.value })}
                error={fieldError(error, `lines.${k}.label`)}
              />
              <Field
                label="Qté"
                type="number"
                min={1}
                value={l.quantity}
                onChange={(e) => setLine(k, { quantity: e.target.value })}
                error={fieldError(error, `lines.${k}.quantity`)}
              />
              <Field
                label="Prix unitaire (FCFA) *"
                inputMode="numeric"
                value={l.unitAmount}
                onChange={(e) => setLine(k, { unitAmount: e.target.value })}
                error={fieldError(error, `lines.${k}.unitAmount`)}
              />
              <Button
                type="button"
                variant="subtle"
                aria-label="Retirer la ligne"
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((_, i) => i !== k))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setLines((ls) => [
                  ...ls,
                  { feeTypeId: '', label: '', quantity: '1', unitAmount: '' },
                ])
              }
            >
              <Plus className="size-4" />
              Ajouter une ligne
            </Button>
            <p className="text-sm text-navy">
              Total : <b className="tabular-nums">{formatFcfa(total)}</b>
            </p>
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-navy">Échéancier</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" checked={!custom} onChange={() => setCustom(false)} />
              Une seule échéance (délai de paiement des réglages)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                checked={custom}
                onChange={() => {
                  setCustom(true);
                  if (installments.length === 0) {
                    setInstallments([
                      { label: 'Échéance 1', dueDate: '', amount: String(total || '') },
                    ]);
                  }
                }}
              />
              Échéances personnalisées
            </label>
          </div>
          {custom && (
            <>
              {installments.map((i, k) => (
                <div key={k} className="grid items-end gap-2 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
                  <Field
                    label="Libellé"
                    value={i.label}
                    onChange={(e) => setInst(k, { label: e.target.value })}
                  />
                  <Field
                    label="Date limite *"
                    type="date"
                    value={i.dueDate}
                    onChange={(e) => setInst(k, { dueDate: e.target.value })}
                    error={fieldError(error, `installments.${k}.dueDate`)}
                  />
                  <Field
                    label="Montant (FCFA) *"
                    inputMode="numeric"
                    value={i.amount}
                    onChange={(e) => setInst(k, { amount: e.target.value })}
                    error={fieldError(error, `installments.${k}.amount`)}
                  />
                  <Button
                    type="button"
                    variant="subtle"
                    aria-label="Retirer l’échéance"
                    disabled={installments.length === 1}
                    onClick={() => setInstallments((ls) => ls.filter((_, x) => x !== k))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              <div className="flex items-center justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setInstallments((ls) => [
                      ...ls,
                      {
                        label: `Échéance ${ls.length + 1}`,
                        dueDate: '',
                        amount: String(Math.max(0, total - scheduled)),
                      },
                    ])
                  }
                >
                  <Plus className="size-4" />
                  Ajouter une échéance
                </Button>
                <p className={scheduled === total ? 'text-sm text-success' : 'text-sm text-danger'}>
                  Échéances : {formatFcfa(scheduled)} / {formatFcfa(total)}
                </p>
              </div>
            </>
          )}
        </fieldset>

        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={!!busy}>
            Annuler
          </Button>
          <Button
            type="submit"
            variant={invoice ? 'primary' : 'secondary'}
            loading={busy === 'save'}
            disabled={!!busy}
          >
            {invoice ? 'Enregistrer' : 'Enregistrer le brouillon'}
          </Button>
          {!invoice && (
            <Button
              type="button"
              loading={busy === 'issue'}
              disabled={!!busy}
              onClick={() => void save(true)}
            >
              Enregistrer et émettre
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
