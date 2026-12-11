'use client';

import { REMINDER_KIND_LABELS, type DebtorDto, type ReminderDto } from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { BellRing, CheckCircle2, History } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { Card } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { frDay } from './shared';

/** Impayés : débiteurs (reste dû, retard), relances manuelles groupées et historique des relances. */
export function DebtsPage() {
  const [reloadKey, setReloadKey] = useState(0);
  return (
    <div className="space-y-6">
      <DebtorsList reloadKey={reloadKey} onReminded={() => setReloadKey((k) => k + 1)} />
      <Card
        title="Relances envoyées"
        description="Relances manuelles et automatiques (une par palier de retard et par échéance), par notification et par e-mail."
      >
        <RemindersList reloadKey={reloadKey} />
      </Card>
    </div>
  );
}

function DebtorsList({ reloadKey, onReminded }: { reloadKey: number; onReminded: () => void }) {
  const router = useRouter();
  const canRemind = useCan('finance.reminder.send');
  const [overdueOnly, setOverdueOnly] = useState('true');
  const [minDaysLate, setMinDaysLate] = useState('');
  const [reminding, setReminding] = useState<{ rows: DebtorDto[]; clear: () => void } | null>(null);
  const params = {
    overdueOnly: overdueOnly || undefined,
    minDaysLate: minDaysLate || undefined,
  };
  const query = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => !!e[1]),
  ).toString();
  const columns: DataColumn<DebtorDto>[] = [
    {
      key: 'student',
      header: 'Étudiant',
      sortKey: 'studentName',
      render: (r) => (
        <div>
          <p className="text-navy">{r.studentName}</p>
          <p className="text-xs text-muted">
            {r.matricule}
            {r.programName ? ` · ${r.programName}` : ''}
          </p>
        </div>
      ),
    },
    { key: 'invoices', header: 'Factures', align: 'right', render: (r) => r.invoices },
    {
      key: 'balance',
      header: 'Reste dû',
      sortKey: 'balance',
      align: 'right',
      render: (r) => <MoneyDisplay amount={r.balance} />,
    },
    {
      key: 'overdue',
      header: 'Échu',
      sortKey: 'overdueAmount',
      align: 'right',
      render: (r) =>
        r.overdueAmount > 0 ? (
          <span className="font-medium text-danger">
            <MoneyDisplay amount={r.overdueAmount} />
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'late',
      header: 'Retard',
      sortKey: 'daysLate',
      align: 'right',
      render: (r) =>
        r.daysLate > 0 ? (
          <Badge tone={r.daysLate >= 30 ? 'danger' : 'warning'}>
            {r.daysLate} j depuis le {frDay(r.oldestDueDate)}
          </Badge>
        ) : (
          '—'
        ),
    },
    {
      key: 'reminders',
      header: 'Relances',
      render: (r) =>
        r.reminders > 0 ? (
          <span>
            {r.reminders} · dernière le {frDay(r.lastReminderAt)}
          </span>
        ) : (
          <span className="text-muted">Aucune</span>
        ),
    },
  ];
  return (
    <>
      <DataTable<DebtorDto>
        endpoint="/finance/debtors"
        params={params}
        columns={columns}
        unit="débiteur(s)"
        defaultSort="-daysLate"
        searchPlaceholder="Étudiant, matricule…"
        reloadKey={reloadKey}
        exportPath={`/finance/debtors/export${query ? `?${query}` : ''}`}
        selectable={canRemind}
        bulkActions={
          canRemind
            ? (rows, clear) => (
                <Button size="sm" onClick={() => setReminding({ rows, clear })}>
                  <BellRing className="size-4" />
                  Relancer ({rows.length})
                </Button>
              )
            : undefined
        }
        onRowClick={(r) => router.push(`/etudiants/${r.studentId}`)}
        filters={
          <>
            <FilterSelect label="Débiteurs" value={overdueOnly} onChange={setOverdueOnly}>
              <option value="true">Avec une échéance dépassée</option>
              <option value="">Tous les soldes dus</option>
            </FilterSelect>
            <FilterSelect label="Retard minimum" value={minDaysLate} onChange={setMinDaysLate}>
              <option value="">Tout retard</option>
              <option value="7">7 jours et plus</option>
              <option value="30">30 jours et plus</option>
              <option value="60">60 jours et plus</option>
              <option value="90">90 jours et plus</option>
            </FilterSelect>
          </>
        }
        empty={{
          icon: <CheckCircle2 className="size-5" />,
          title: 'Aucun impayé',
          description: 'Aucun étudiant ne présente de solde dû selon ces critères.',
        }}
      />
      {reminding && (
        <ReminderDialog
          rows={reminding.rows}
          onClose={() => setReminding(null)}
          onSent={() => {
            reminding.clear();
            setReminding(null);
            onReminded();
          }}
        />
      )}
    </>
  );
}

function ReminderDialog({
  rows,
  onClose,
  onSent,
}: {
  rows: DebtorDto[];
  onClose: () => void;
  onSent: () => void;
}) {
  const toast = useToast();
  const [message, setMessage] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const total = rows.reduce((s, r) => s + r.balance, 0);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<{ sent: number; skipped: number }>('/finance/reminders', {
      method: 'POST',
      body: { studentIds: rows.map((r) => r.studentId), message: message || null },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const { sent, skipped } = result.data as { sent: number; skipped: number };
    toast.success(
      `${sent} relance(s) envoyée(s)${skipped ? ` ; ${skipped} sans solde dû ignorée(s)` : ''}.`,
    );
    onSent();
  }
  return (
    <Dialog open onClose={onClose} title="Relancer les débiteurs">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm text-navy">
          {rows.length} étudiant(s), {formatFcfa(total)} restant dus. Chacun reçoit une notification
          et un e-mail (ainsi que ses parents et tuteurs rattachés) rappelant son solde et ses
          échéances.
        </p>
        <Field
          label="Message complémentaire"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          error={fieldError(error, 'message')}
          placeholder="Ex. Merci de régulariser avant les examens."
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button type="submit" loading={busy}>
            <BellRing className="size-4" />
            Envoyer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

const CHANNELS: Record<string, string> = { in_app: 'notification', email: 'e-mail' };

function RemindersList({ reloadKey }: { reloadKey: number }) {
  const [kind, setKind] = useState('');
  const columns: DataColumn<ReminderDto>[] = [
    {
      key: 'sentAt',
      header: 'Envoyée le',
      render: (r) => (
        <div>
          <p>{new Date(r.sentAt).toLocaleString('fr-SN')}</p>
          <p className="text-xs text-muted">{r.sentBy ?? 'Automatique'}</p>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Étudiant',
      render: (r) => (
        <div>
          <p className="text-navy">{r.studentName}</p>
          {r.invoiceNumber && <p className="text-xs text-muted">{r.invoiceNumber}</p>}
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Type',
      render: (r) => (
        <Badge tone={r.kind === 'manual' ? 'info' : 'neutral'}>
          {REMINDER_KIND_LABELS[r.kind]}
          {r.stage ? ` · J+${r.stage}` : ''}
        </Badge>
      ),
    },
    {
      key: 'amount',
      header: 'Montant rappelé',
      align: 'right',
      render: (r) => <MoneyDisplay amount={r.amountDue} />,
    },
    {
      key: 'recipients',
      header: 'Destinataires',
      render: (r) =>
        `${r.recipients} · ${r.channels.map((c) => CHANNELS[c] ?? c).join(', ') || 'aucun canal'}`,
    },
  ];
  return (
    <DataTable<ReminderDto>
      endpoint="/finance/reminders"
      params={{ kind: kind || undefined }}
      columns={columns}
      unit="relance(s)"
      reloadKey={reloadKey}
      pageSize={10}
      filters={
        <FilterSelect label="Type" value={kind} onChange={setKind}>
          <option value="">Manuelles et automatiques</option>
          <option value="manual">Manuelles</option>
          <option value="automatic">Automatiques</option>
        </FilterSelect>
      }
      empty={{
        icon: <History className="size-5" />,
        title: 'Aucune relance',
        description:
          'Les relances automatiques partent selon les paliers définis dans les réglages financiers.',
      }}
    />
  );
}
