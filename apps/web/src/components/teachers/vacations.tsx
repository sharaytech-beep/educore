'use client';

import {
  TEACHER_CONTRACT_TYPE_LABELS,
  VACATION_STATUSES,
  VACATION_STATUS_LABELS,
  type VacationDto,
  type VacationPreviewDto,
} from '@educore/validation';
import { Ban, Banknote, Plus, Wallet } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { IconAction } from '@/components/institution/row-actions';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay, MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { VacationStatusBadge, formatMinutes, todayIso, useTeacherOptions } from './shared';

type Action = { kind: 'pay' | 'cancel'; vacation: VacationDto };

/** États de vacation : heures validées et payables × taux, validés par la direction, payés par la comptabilité. */
export function VacationsList() {
  const canCreate = useCan('teachers.hours.validate');
  const canPay = useCan('teachers.contract.manage');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  const columns: DataColumn<VacationDto>[] = [
    {
      key: 'reference',
      header: 'Référence',
      sortKey: 'reference',
      render: (v) => (
        <div>
          <p className="font-medium text-navy tabular-nums">{v.reference}</p>
          <p className="text-xs text-muted">{v.teacherName}</p>
        </div>
      ),
    },
    {
      key: 'period',
      header: 'Période',
      sortKey: 'periodStart',
      render: (v) => (
        <span className="text-sm">
          <DateDisplay value={v.periodStart} /> → <DateDisplay value={v.periodEnd} />
        </span>
      ),
    },
    {
      key: 'minutes',
      header: 'Heures payées',
      align: 'right',
      render: (v) => <span className="tabular-nums">{formatMinutes(v.minutes)}</span>,
    },
    {
      key: 'amount',
      header: 'Montant',
      sortKey: 'amount',
      align: 'right',
      render: (v) => (
        <span className="font-medium text-navy">
          <MoneyDisplay amount={v.amount} />
        </span>
      ),
    },
    {
      key: 'status',
      header: 'État',
      render: (v) => (
        <div>
          <VacationStatusBadge status={v.status} />
          {v.paymentReference && (
            <p className="mt-1 text-xs text-muted">
              {v.paymentReference} · <DateDisplay value={v.paidAt} />
            </p>
          )}
          {v.cancelReason && <p className="mt-1 text-xs text-muted">{v.cancelReason}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (v) =>
        v.status === 'validated' && (
          <div className="flex justify-end gap-1">
            {canPay && (
              <IconAction
                label={`Constater le paiement de ${v.reference}`}
                onClick={() => setAction({ kind: 'pay', vacation: v })}
              >
                <Banknote className="size-4" />
              </IconAction>
            )}
            {canCreate && (
              <IconAction
                label={`Annuler ${v.reference}`}
                danger
                onClick={() => setAction({ kind: 'cancel', vacation: v })}
              >
                <Ban className="size-4" />
              </IconAction>
            )}
          </div>
        ),
    },
  ];

  return (
    <>
      <DataTable<VacationDto>
        endpoint="/teacher-vacations"
        columns={columns}
        params={{ status }}
        defaultSort="-validatedAt"
        unit="état(s)"
        searchPlaceholder="Référence ou enseignant…"
        reloadKey={reloadKey}
        actions={
          canCreate && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              Nouvel état de vacation
            </Button>
          )
        }
        filters={
          <div className="w-44">
            <SelectField label="État" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous</option>
              {VACATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {VACATION_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
        }
        empty={{
          icon: <Wallet className="size-5" />,
          title: 'Aucun état de vacation',
          description:
            'Un état regroupe les heures validées et payables d’un enseignant sur une période, au taux de son contrat.',
        }}
      />
      {creating && (
        <NewVacationDialog
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            reload();
          }}
        />
      )}
      {action && (
        <ActionDialog
          action={action}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function monthBounds(): { start: string; end: string } {
  const today = todayIso();
  const [y, m] = today.split('-').map(Number) as [number, number];
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  const last = new Date(Date.UTC(prev.y, prev.m, 0)).getUTCDate();
  const mm = String(prev.m).padStart(2, '0');
  return { start: `${prev.y}-${mm}-01`, end: `${prev.y}-${mm}-${last}` };
}

function NewVacationDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const teachers = useTeacherOptions();
  const bounds = monthBounds();
  const [teacherId, setTeacherId] = useState('');
  const [periodStart, setPeriodStart] = useState(bounds.start);
  const [periodEnd, setPeriodEnd] = useState(bounds.end);
  const [preview, setPreview] = useState<VacationPreviewDto | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const body = { teacherId, periodStart, periodEnd };

  async function calculate() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<VacationPreviewDto>('/teacher-vacations/preview', { body });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPreview(result.data);
  }

  async function validate() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<VacationDto>('/teacher-vacations', { body });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`État ${result.data.reference} validé.`);
    onSaved();
  }

  const changed = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPreview(null);
  };

  return (
    <Dialog open onClose={onClose} title="Nouvel état de vacation" wide>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void (preview ? validate() : calculate());
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Enseignant *"
            value={teacherId}
            onChange={(e) => changed(setTeacherId)(e.target.value)}
            error={fieldError(error, 'teacherId')}
          >
            <option value="">Choisir…</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.lastName} {t.firstName}
              </option>
            ))}
          </SelectField>
          <Field
            label="Du *"
            type="date"
            value={periodStart}
            onChange={(e) => changed(setPeriodStart)(e.target.value)}
            error={fieldError(error, 'periodStart')}
          />
          <Field
            label="Au *"
            type="date"
            value={periodEnd}
            onChange={(e) => changed(setPeriodEnd)(e.target.value)}
            error={fieldError(error, 'periodEnd')}
          />
        </div>
        {preview && (
          <div className="space-y-3 rounded-lg bg-surface p-4">
            <p className="text-sm">
              {formatMinutes(preview.validatedMinutes)} validées non payées sur la période, dont{' '}
              <strong>{formatMinutes(preview.billableMinutes)} payables</strong>.
            </p>
            {preview.lines.length > 0 && (
              <Table>
                <THead>
                  <Tr>
                    <Th>Contrat</Th>
                    <Th className="text-right">Taux</Th>
                    <Th className="text-right">Heures</Th>
                    <Th className="text-right">Montant</Th>
                  </Tr>
                </THead>
                <tbody>
                  {preview.lines.map((l) => (
                    <Tr key={l.contractId}>
                      <Td>{TEACHER_CONTRACT_TYPE_LABELS[l.contractType]}</Td>
                      <Td className="text-right">
                        <MoneyDisplay amount={l.hourlyRate} />
                      </Td>
                      <Td className="text-right tabular-nums">{formatMinutes(l.minutes)}</Td>
                      <Td className="text-right">
                        <MoneyDisplay amount={l.amount} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
            <p className="text-right text-lg font-semibold text-navy">
              Total : <MoneyDisplay amount={preview.amount} />
            </p>
            {preview.warnings.map((w) => (
              <Alert key={w} tone="info">
                {w}
              </Alert>
            ))}
          </div>
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          {preview ? (
            <Button type="submit" loading={busy} disabled={preview.billableMinutes === 0}>
              Valider l’état
            </Button>
          ) : (
            <Button type="submit" loading={busy}>
              Calculer
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

function ActionDialog({
  action,
  onClose,
  onDone,
}: {
  action: Action;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [paymentReference, setPaymentReference] = useState('');
  const [paidOn, setPaidOn] = useState(todayIso());
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const { vacation } = action;
  const paying = action.kind === 'pay';

  async function submit() {
    setBusy(true);
    setError(null);
    const result = paying
      ? await apiFetch(`/teacher-vacations/${vacation.id}/pay`, {
          body: { paymentReference, paidOn },
        })
      : await apiFetch(`/teacher-vacations/${vacation.id}/cancel`, { body: { reason } });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(paying ? 'Paiement enregistré.' : 'État annulé.');
    onDone();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={paying ? `Paiement de ${vacation.reference}` : `Annuler ${vacation.reference}`}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm">
          {vacation.teacherName} · <MoneyDisplay amount={vacation.amount} />
        </p>
        {paying ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Référence du paiement *"
              placeholder="Virement, chèque…"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              error={fieldError(error, 'paymentReference')}
            />
            <Field
              label="Payé le"
              type="date"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
              error={fieldError(error, 'paidOn')}
            />
          </div>
        ) : (
          <TextArea
            label="Motif de l’annulation *"
            value={reason}
            onChange={setReason}
            rows={3}
            error={fieldError(error, 'reason')}
            hint="Les heures redeviennent disponibles pour un nouvel état."
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button type="submit" variant={paying ? 'primary' : 'danger'} loading={busy}>
            {paying ? 'Enregistrer le paiement' : 'Annuler l’état'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
