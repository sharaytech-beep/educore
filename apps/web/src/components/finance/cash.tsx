'use client';

import {
  CASH_TRANSACTION_KIND_LABELS,
  type CashRegisterDto,
  type CashSessionDetail,
  type CashSessionDto,
} from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calculator,
  FileDown,
  Landmark,
  Lock,
  Pencil,
  Plus,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCampusOptions } from '@/components/institution/campuses';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { KpiCard } from '@/components/ui/kpi-card';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { Row } from './payments';
import { parseFcfa } from './shared';

const dateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-SN') : '—');

/**
 * Caisse : le caissier ouvre une session sur une caisse avec son fond, encaisse (les espèces saisies dans
 * Paiements y sont inscrites), décaisse les dépenses autorisées puis clôture avec le comptage. Le superviseur
 * gère les caisses et consulte toutes les sessions et leurs journaux, sans encaisser.
 */
export function CashDesk() {
  const canOperate = useCan('finance.cash.operate');
  const canSupervise = useCan('finance.cash.supervise');
  const [reloadKey, setReloadKey] = useState(0);
  const refresh = () => setReloadKey((k) => k + 1);
  return (
    <div className="space-y-6">
      {canOperate && <CurrentSession reloadKey={reloadKey} onChanged={refresh} />}
      <SessionsHistory supervise={canSupervise} reloadKey={reloadKey} />
      {canSupervise && <RegistersCard onChanged={refresh} />}
    </div>
  );
}

function CurrentSession({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const { data, error, loading, reload, mutate } = useApi<CashSessionDetail | null>(
    `/cash/sessions/current?v=${reloadKey}`,
  );
  // Sans session ouverte, l'API répond un corps vide : `data` reste vide.
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) {
    return (
      <OpenSessionCard
        onOpened={(s) => {
          mutate(s);
          onChanged();
        }}
      />
    );
  }
  return (
    <SessionPanel
      session={data}
      onChanged={(s) => {
        mutate(s.status === 'open' ? s : null);
        onChanged();
      }}
    />
  );
}

function OpenSessionCard({ onOpened }: { onOpened: (s: CashSessionDetail) => void }) {
  const toast = useToast();
  const registers = useApi<CashRegisterDto[]>('/cash/registers');
  const free = (registers.data ?? []).filter((r) => !r.archived);
  const [registerId, setRegisterId] = useState('');
  const [openingFloat, setOpeningFloat] = useState('0');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<CashSessionDetail>('/cash/sessions', {
      method: 'POST',
      body: { registerId, openingFloat: parseFcfa(openingFloat) },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Caisse « ${result.data.registerName} » ouverte.`);
    onOpened(result.data);
  }
  return (
    <Card
      title="Ouvrir la caisse"
      description="Aucune session ouverte à votre nom. Les paiements en espèces exigent une caisse ouverte."
    >
      {registers.loading && !registers.data ? (
        <Loading />
      ) : free.length === 0 ? (
        <Alert tone="info">
          Aucune caisse n’est configurée. Un responsable (supervision de caisse) doit d’abord en
          créer une.
        </Alert>
      ) : (
        <form
          className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <SelectField
            label="Caisse *"
            value={registerId}
            onChange={(e) => setRegisterId(e.target.value)}
            error={fieldError(error, 'registerId')}
          >
            <option value="">Choisir…</option>
            {free.map((r) => (
              <option key={r.id} value={r.id} disabled={!!r.openSession}>
                {r.name}
                {r.campusName ? ` — ${r.campusName}` : ''}
                {r.openSession
                  ? ` (ouverte par ${r.openSession.openedBy ?? 'un autre caissier'})`
                  : ''}
              </option>
            ))}
          </SelectField>
          <Field
            label="Fond de caisse (FCFA)"
            inputMode="numeric"
            value={openingFloat}
            onChange={(e) => setOpeningFloat(e.target.value)}
            error={fieldError(error, 'openingFloat')}
          />
          <Button type="submit" loading={busy} disabled={!registerId}>
            <Wallet className="size-4" />
            Ouvrir
          </Button>
          {error && !error.details && (
            <div className="sm:col-span-3">
              <Alert tone="error">{error.message}</Alert>
            </div>
          )}
        </form>
      )}
    </Card>
  );
}

/** Session : totaux, mouvements, dépense, clôture et journal. */
function SessionPanel({
  session,
  onChanged,
  supervision = false,
}: {
  session: CashSessionDetail;
  onChanged?: (s: CashSessionDetail) => void;
  supervision?: boolean;
}) {
  const [dialog, setDialog] = useState<'expense' | 'close' | null>(null);
  const [busy, setBusy] = useState(false);
  const [pdfError, setPdfError] = useState<ApiError | null>(null);
  const s = session;
  async function journal() {
    setBusy(true);
    setPdfError(null);
    const result = await openPdf(
      supervision
        ? `/cash/supervision/sessions/${s.id}/journal.pdf`
        : `/cash/sessions/${s.id}/journal.pdf`,
    );
    setBusy(false);
    if (!result.ok) setPdfError(result.error);
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-navy">
            {s.registerName}
            <Badge tone={s.status === 'open' ? 'success' : 'neutral'}>
              {s.status === 'open' ? 'Ouverte' : 'Clôturée'}
            </Badge>
          </h2>
          <p className="text-sm text-muted">
            Ouverte le {dateTime(s.openedAt)}
            {s.openedBy ? ` par ${s.openedBy}` : ''}
            {s.closedAt ? ` · clôturée le ${dateTime(s.closedAt)}` : ''}
            {s.closedBy ? ` par ${s.closedBy}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={busy} onClick={() => void journal()}>
            <FileDown className="size-4" />
            Journal
          </Button>
          {s.can.operate && (
            <>
              <Link
                href="/finances/paiements"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm text-navy shadow-sm ring-1 ring-line hover:bg-surface"
              >
                <ArrowDownCircle className="size-4" />
                Encaisser
              </Link>
              <Button variant="secondary" onClick={() => setDialog('expense')}>
                <ArrowUpCircle className="size-4" />
                Dépense
              </Button>
            </>
          )}
          {s.can.close && (
            <Button onClick={() => setDialog('close')}>
              <Lock className="size-4" />
              Clôturer
            </Button>
          )}
        </div>
      </div>
      {pdfError && <Alert tone="error">{pdfError.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Fond de caisse"
          value={<MoneyDisplay amount={s.openingFloat} />}
          icon={<Wallet className="size-5" />}
          tone="navy"
        />
        <KpiCard
          label="Entrées"
          value={<MoneyDisplay amount={s.receipts} />}
          icon={<ArrowDownCircle className="size-5" />}
          tone="success"
        />
        <KpiCard
          label="Sorties"
          value={<MoneyDisplay amount={s.expenses} />}
          icon={<ArrowUpCircle className="size-5" />}
          tone="warning"
        />
        <KpiCard
          label={s.status === 'open' ? 'Solde théorique' : 'Attendu à la clôture'}
          value={<MoneyDisplay amount={s.expectedAmount} />}
          icon={<Calculator className="size-5" />}
          tone="primary"
          hint={
            s.status === 'closed' && s.countedAmount !== null
              ? `Compté : ${formatFcfa(s.countedAmount)} · écart ${formatFcfa(s.difference ?? 0)}`
              : undefined
          }
        />
      </div>
      {s.status === 'closed' && s.difference !== null && s.difference !== 0 && (
        <Alert tone="warning">
          Écart de caisse de {formatFcfa(s.difference)} (
          {s.difference > 0 ? 'excédent' : 'manquant'}){s.closingNote ? ` — ${s.closingNote}` : ''}.
        </Alert>
      )}
      <Card title="Mouvements">
        {s.transactions.length === 0 ? (
          <p className="text-sm text-muted">Aucun mouvement pour l’instant.</p>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Heure</Th>
                <Th>Pièce</Th>
                <Th>Nature</Th>
                <Th>Libellé</Th>
                <Th align="right">Montant</Th>
              </Tr>
            </THead>
            <tbody>
              {s.transactions.map((t) => (
                <Tr key={t.id}>
                  <Td>{dateTime(t.createdAt)}</Td>
                  <Td className="font-medium text-navy">
                    {t.paymentId ? (
                      <Link
                        href={`/finances/paiements/${t.paymentId}`}
                        className="text-primary hover:underline"
                      >
                        {t.reference}
                      </Link>
                    ) : (
                      t.reference
                    )}
                  </Td>
                  <Td>{CASH_TRANSACTION_KIND_LABELS[t.kind]}</Td>
                  <Td>
                    {t.label}
                    {t.category && <p className="text-xs text-muted">{t.category}</p>}
                  </Td>
                  <Td align="right" className={t.amount < 0 ? 'text-danger' : 'text-success'}>
                    <MoneyDisplay amount={t.amount} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {dialog === 'expense' && (
        <ExpenseDialog
          session={s}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            setDialog(null);
            onChanged?.(r);
          }}
        />
      )}
      {dialog === 'close' && (
        <CloseDialog
          session={s}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            setDialog(null);
            onChanged?.(r);
          }}
        />
      )}
    </div>
  );
}

function ExpenseDialog({
  session,
  onClose,
  onDone,
}: {
  session: CashSessionDetail;
  onClose: () => void;
  onDone: (s: CashSessionDetail) => void;
}) {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<CashSessionDetail>(`/cash/sessions/${session.id}/expenses`, {
      method: 'POST',
      body: { amount: parseFcfa(amount), label, category: category || null },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Dépense inscrite au journal de caisse.');
    onDone(result.data);
  }
  return (
    <Dialog open onClose={onClose} title="Dépense de caisse">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Montant (FCFA) *"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={fieldError(error, 'amount')}
          hint={`Solde théorique : ${formatFcfa(session.expectedAmount)}.`}
        />
        <Field
          label="Libellé *"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          error={fieldError(error, 'label')}
          placeholder="Ex. Achat de fournitures de bureau"
        />
        <Field
          label="Catégorie"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          error={fieldError(error, 'category')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer la dépense
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function CloseDialog({
  session,
  onClose,
  onDone,
}: {
  session: CashSessionDetail;
  onClose: () => void;
  onDone: (s: CashSessionDetail) => void;
}) {
  const toast = useToast();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const value = parseFcfa(counted);
  const difference = Number.isNaN(value) ? null : value - session.expectedAmount;
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<CashSessionDetail>(`/cash/sessions/${session.id}/close`, {
      method: 'POST',
      body: { countedAmount: value, note: note || null },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Caisse clôturée.');
    onDone(result.data);
  }
  return (
    <Dialog open onClose={onClose} title={`Clôturer « ${session.registerName} »`}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <dl className="space-y-2 text-sm">
          <Row label="Fond de caisse" value={<MoneyDisplay amount={session.openingFloat} />} />
          <Row label="Entrées" value={<MoneyDisplay amount={session.receipts} />} />
          <Row label="Sorties" value={<MoneyDisplay amount={session.expenses} />} />
          <Row
            label="Solde théorique"
            value={<MoneyDisplay amount={session.expectedAmount} />}
            strong
          />
        </dl>
        <Field
          label="Montant compté (FCFA) *"
          inputMode="numeric"
          value={counted}
          onChange={(e) => setCounted(e.target.value)}
          error={fieldError(error, 'countedAmount')}
        />
        {difference !== null && counted !== '' && (
          <Alert tone={difference === 0 ? 'success' : 'warning'}>
            {difference === 0
              ? 'Aucun écart.'
              : `Écart de ${formatFcfa(difference)} (${difference > 0 ? 'excédent' : 'manquant'}) : une observation est obligatoire.`}
          </Alert>
        )}
        <Field
          label={difference ? 'Observation *' : 'Observation'}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={fieldError(error, 'note')}
        />
        <p className="text-xs text-muted">
          Une session clôturée ne peut plus être modifiée ; les espèces encaissées dans cette
          session ne peuvent plus être annulées.
        </p>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button type="submit" loading={busy} disabled={counted === ''}>
            Clôturer la caisse
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Historique des sessions : les siennes, ou toutes pour le superviseur. */
function SessionsHistory({ supervise, reloadKey }: { supervise: boolean; reloadKey: number }) {
  const registers = useApi<CashRegisterDto[]>(supervise ? '/cash/registers/all' : null).data ?? [];
  const [registerId, setRegisterId] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const columns: DataColumn<CashSessionDto>[] = [
    { key: 'register', header: 'Caisse', render: (r) => r.registerName },
    {
      key: 'opened',
      header: 'Ouverture',
      render: (r) => (
        <div>
          <p>{dateTime(r.openedAt)}</p>
          {r.openedBy && <p className="text-xs text-muted">{r.openedBy}</p>}
        </div>
      ),
    },
    { key: 'closed', header: 'Clôture', render: (r) => dateTime(r.closedAt) },
    {
      key: 'receipts',
      header: 'Entrées',
      align: 'right',
      render: (r) => <MoneyDisplay amount={r.receipts} />,
    },
    {
      key: 'expenses',
      header: 'Sorties',
      align: 'right',
      render: (r) => <MoneyDisplay amount={r.expenses} />,
    },
    {
      key: 'difference',
      header: 'Écart',
      align: 'right',
      render: (r) =>
        r.difference === null ? (
          '—'
        ) : (
          <span className={r.difference === 0 ? undefined : 'font-medium text-danger'}>
            <MoneyDisplay amount={r.difference} />
          </span>
        ),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (r) => (
        <Badge tone={r.status === 'open' ? 'success' : 'neutral'}>
          {r.status === 'open' ? 'Ouverte' : 'Clôturée'}
        </Badge>
      ),
    },
  ];
  return (
    <Card title={supervise ? 'Sessions de caisse' : 'Mes sessions'}>
      <DataTable<CashSessionDto>
        endpoint={supervise ? '/cash/sessions' : '/cash/sessions/mine'}
        params={{ registerId: registerId || undefined, status: status || undefined }}
        columns={columns}
        unit="session(s)"
        reloadKey={reloadKey}
        onRowClick={(r) => setSelected(r.id)}
        filters={
          <>
            {supervise && (
              <FilterSelect label="Caisse" value={registerId} onChange={setRegisterId}>
                <option value="">Toutes les caisses</option>
                {registers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </FilterSelect>
            )}
            <FilterSelect label="Statut" value={status} onChange={setStatus}>
              <option value="">Ouvertes et clôturées</option>
              <option value="open">Ouvertes</option>
              <option value="closed">Clôturées</option>
            </FilterSelect>
          </>
        }
        empty={{
          icon: <Landmark className="size-5" />,
          title: 'Aucune session',
          description: 'Chaque ouverture de caisse crée une session, clôturée par un comptage.',
        }}
      />
      {selected && (
        <SessionDialog id={selected} supervise={supervise} onClose={() => setSelected(null)} />
      )}
    </Card>
  );
}

function SessionDialog({
  id,
  supervise,
  onClose,
}: {
  id: string;
  supervise: boolean;
  onClose: () => void;
}) {
  const { data, error, loading, reload } = useApi<CashSessionDetail>(
    supervise ? `/cash/supervision/sessions/${id}` : `/cash/sessions/${id}`,
  );
  return (
    <Dialog open onClose={onClose} title="Session de caisse" wide>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data ? (
        <SessionPanel
          session={{ ...data, can: { operate: false, close: false } }}
          supervision={supervise}
        />
      ) : null}
    </Dialog>
  );
}

/** Caisses de l'établissement (supervision). */
function RegistersCard({ onChanged }: { onChanged: () => void }) {
  const { data, error, loading, reload, mutate } = useApi<CashRegisterDto[]>('/cash/registers/all');
  const [editing, setEditing] = useState<CashRegisterDto | 'new' | null>(null);
  return (
    <Card
      title="Caisses"
      description="Une caisse n’est ouverte que par un caissier à la fois ; un caissier n’a qu’une caisse ouverte."
      actions={
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus className="size-4" />
          Nouvelle caisse
        </Button>
      }
    >
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (data ?? []).length === 0 ? (
        <p className="text-sm text-muted">
          Aucune caisse. Créez-en une pour permettre l’encaissement.
        </p>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Caisse</Th>
              <Th>Campus</Th>
              <Th>Session en cours</Th>
              <Th>Statut</Th>
              <Th align="right">
                <span className="sr-only">Actions</span>
              </Th>
            </Tr>
          </THead>
          <tbody>
            {(data ?? []).map((r) => (
              <Tr key={r.id}>
                <Td className="font-medium text-navy">{r.name}</Td>
                <Td>{r.campusName ?? 'Tous'}</Td>
                <Td>
                  {r.openSession
                    ? `${r.openSession.openedBy ?? '—'} depuis ${dateTime(r.openSession.openedAt)}`
                    : '—'}
                </Td>
                <Td>
                  <Badge tone={r.archived ? 'neutral' : 'success'}>
                    {r.archived ? 'Archivée' : 'Active'}
                  </Badge>
                </Td>
                <Td align="right">
                  <Button
                    size="sm"
                    variant="subtle"
                    aria-label={`Modifier ${r.name}`}
                    onClick={() => setEditing(r)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && (
        <RegisterDialog
          register={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(rows) => {
            mutate(rows);
            setEditing(null);
            onChanged();
          }}
        />
      )}
    </Card>
  );
}

function RegisterDialog({
  register,
  onClose,
  onSaved,
}: {
  register: CashRegisterDto | null;
  onClose: () => void;
  onSaved: (rows: CashRegisterDto[]) => void;
}) {
  const toast = useToast();
  const campuses = useCampusOptions();
  const [name, setName] = useState(register?.name ?? '');
  const [campusId, setCampusId] = useState(register?.campusId ?? '');
  const [archived, setArchived] = useState(register?.archived ?? false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<CashRegisterDto[]>(
      register ? `/cash/registers/${register.id}` : '/cash/registers',
      { method: register ? 'PATCH' : 'POST', body: { name, campusId, archived } },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(register ? 'Caisse modifiée.' : 'Caisse créée.');
    onSaved(result.data);
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={register ? `Modifier « ${register.name} »` : 'Nouvelle caisse'}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Nom *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldError(error, 'name')}
          placeholder="Ex. Caisse principale"
        />
        <SelectField
          label="Campus"
          value={campusId}
          onChange={(e) => setCampusId(e.target.value)}
          error={fieldError(error, 'campusId')}
        >
          <option value="">Tous les campus</option>
          {campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        {register && (
          <CheckboxField
            label="Archivée (ne peut plus être ouverte)"
            checked={archived}
            onChange={setArchived}
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
