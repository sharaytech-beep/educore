'use client';

import type { LeaveDaysPreviewDto, LeaveRequestDto, MyLeavesDto } from '@educore/validation';
import { CalendarOff, Plus, Palmtree } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDate, LeaveStatusBadge } from './common';

/** Espace personnel : soldes de l'année, demande de congé (jours ouvrés calculés en direct), historique. */
export function MyLeaves() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<MyLeavesDto>('/hr/leaves/mine');
  const [asking, setAsking] = useState(false);
  const [cancelling, setCancelling] = useState<LeaveRequestDto | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  if (!data.employee) {
    return (
      <EmptyState
        title="Aucune fiche du personnel reliée à votre compte"
        icon={<CalendarOff className="size-5" />}
      >
        Pour demander un congé, les ressources humaines doivent relier votre compte à votre fiche
        employé.
      </EmptyState>
    );
  }

  async function cancel() {
    if (!cancelling) return;
    setBusy(true);
    const result = await apiFetch(`/hr/leaves/${cancelling.id}/cancel`, { method: 'POST' });
    setBusy(false);
    setCancelling(null);
    if (result.ok) {
      toast.success('Demande annulée.');
      reload();
    } else toast.error(result.error.message);
  }

  const counted = data.balances.filter((b) => b.remaining !== null);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {counted.map((b) => {
          const used = b.entitlement
            ? Math.min(100, ((b.taken + b.pending) / b.entitlement) * 100)
            : 0;
          return (
            <div
              key={b.leaveTypeId}
              className="rounded-xl border border-line bg-white p-5 shadow-card"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-muted">{b.leaveTypeName}</p>
                <Palmtree className="size-5 text-primary" aria-hidden />
              </div>
              <p className="mt-2 text-3xl font-semibold text-navy tabular-nums">
                {b.remaining}
                <span className="ml-1 text-base font-normal text-muted">/ {b.entitlement} j</span>
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${used}%` }} />
              </div>
              <p className="mt-2 text-xs text-muted">
                {b.taken} pris{b.pending ? ` · ${b.pending} en attente` : ''} · année {b.year}
              </p>
            </div>
          );
        })}
      </div>

      <Card
        title="Mes demandes"
        description={`${data.employee.name} · ${data.employee.employeeNumber}`}
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setAsking(true)}>
            Demander un congé
          </Button>
        }
      >
        {data.requests.length === 0 ? (
          <EmptyState title="Aucune demande" icon={<CalendarOff className="size-5" />}>
            Vos demandes et leur suivi apparaîtront ici.
          </EmptyState>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Type</Th>
                <Th>Période</Th>
                <Th align="right">Jours</Th>
                <Th>Statut</Th>
                <Th />
              </tr>
            </THead>
            <tbody>
              {data.requests.map((r) => (
                <Tr key={r.id}>
                  <Td className="font-medium text-navy">{r.leaveTypeName}</Td>
                  <Td className="whitespace-nowrap">
                    {frDate(r.startDate)} → {frDate(r.endDate)}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {r.days}
                  </Td>
                  <Td>
                    <LeaveStatusBadge status={r.status} />
                    {r.decisionNote && (
                      <p className="mt-0.5 text-xs text-muted">{r.decisionNote}</p>
                    )}
                  </Td>
                  <Td align="right">
                    {r.can.cancel && (
                      <Button size="sm" variant="subtle" onClick={() => setCancelling(r)}>
                        Annuler
                      </Button>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {asking && (
        <LeaveRequestDialog
          data={data}
          onClose={() => setAsking(false)}
          onSaved={() => {
            setAsking(false);
            toast.success('Demande envoyée aux ressources humaines.');
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={!!cancelling}
        title="Annuler cette demande ?"
        message="Les jours réservés sont rendus à votre solde."
        confirmLabel="Annuler la demande"
        danger
        loading={busy}
        onConfirm={() => void cancel()}
        onClose={() => setCancelling(null)}
      />
    </div>
  );
}

function LeaveRequestDialog({
  data,
  onClose,
  onSaved,
}: {
  data: MyLeavesDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [typeId, setTypeId] = useState(data.types[0]?.id ?? '');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<LeaveDaysPreviewDto | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const type = data.types.find((t) => t.id === typeId);
  const balance = data.balances.find((b) => b.leaveTypeId === typeId);

  useEffect(() => {
    if (!startDate || !endDate || endDate < startDate) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    void apiFetch<LeaveDaysPreviewDto>(
      `/hr/leaves/preview?startDate=${startDate}&endDate=${endDate}`,
    ).then((r) => {
      if (!cancelled && r.ok) setPreview(r.data);
    });
    return () => {
      cancelled = true;
    };
  }, [startDate, endDate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const form = new FormData();
    form.append('leaveTypeId', typeId);
    form.append('startDate', startDate);
    form.append('endDate', endDate);
    if (reason.trim()) form.append('reason', reason.trim());
    if (file) form.append('file', file);
    const result = await apiForm(`/hr/leaves`, form);
    setSaving(false);
    if (result.ok) onSaved();
    else setError(result.error);
  }

  return (
    <Dialog open onClose={onClose} title="Demander un congé">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <SelectField
          label="Type de congé"
          value={typeId}
          onChange={(e) => setTypeId(e.target.value)}
        >
          {data.types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.paid ? '' : ' (non rémunéré)'}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Premier jour"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
            }}
            error={fieldError(error, 'startDate')}
          />
          <Field
            label="Dernier jour"
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => setEndDate(e.target.value)}
            error={fieldError(error, 'endDate')}
          />
        </div>
        {preview && (
          <div className="rounded-lg bg-primary-light px-4 py-3 text-sm text-navy">
            <strong>{preview.days} jour(s) ouvré(s)</strong>
            {preview.holidays.length > 0 && (
              <span className="text-muted">
                {' '}
                · férié(s) non décompté(s) : {preview.holidays.map(frDate).join(', ')}
              </span>
            )}
            {balance?.remaining !== null && balance && (
              <p className="mt-1 text-xs text-muted">
                Solde disponible : {balance.remaining} jour(s)
                {preview.days > balance.remaining! ? ' — insuffisant' : ''}
              </p>
            )}
          </div>
        )}
        <TextArea label="Motif (facultatif)" rows={2} value={reason} onChange={setReason} />
        {type?.requiresDocument && (
          <Field
            label="Justificatif (obligatoire)"
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            hint="Certificat médical ou autre pièce, PDF ou image."
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={saving} disabled={!typeId || !startDate || !endDate}>
            Envoyer la demande
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
