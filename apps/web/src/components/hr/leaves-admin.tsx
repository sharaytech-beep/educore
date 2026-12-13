'use client';

import { LEAVE_STATUSES, LEAVE_STATUS_LABELS, type LeaveRequestDto } from '@educore/validation';
import { CalendarOff, Check, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { FilterSelect } from '@/components/ui/filter-select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { FileLink, frDate, LeaveStatusBadge } from './common';

/**
 * Décision sur une demande : accord, ou refus motivé. Le serveur refuse qu'on décide de sa propre demande et
 * prévient l'employé (notification interne et e-mail).
 */
export function LeaveDecisionDialog({
  leave,
  onClose,
  onDone,
}: {
  leave: LeaveRequestDto;
  onClose: () => void;
  onDone: (next: LeaveRequestDto) => void;
}) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState<'approved' | 'rejected' | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  async function decide(decision: 'approved' | 'rejected', event?: FormEvent) {
    event?.preventDefault();
    setSaving(decision);
    const result = await apiFetch<LeaveRequestDto>(`/hr/leaves/${leave.id}/decision`, {
      body: { decision, note: note.trim() || null },
    });
    setSaving(null);
    if (result.ok) {
      toast.success(decision === 'approved' ? 'Congé accordé.' : 'Demande refusée.');
      onDone(result.data);
    } else setError(result.error);
  }

  return (
    <Dialog open onClose={onClose} title="Décider de la demande">
      <form onSubmit={(e) => void decide('approved', e)} className="space-y-4" noValidate>
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-surface px-4 py-3 text-sm">
          <div>
            <dt className="text-xs text-muted">Employé</dt>
            <dd className="font-medium text-navy">
              {leave.employeeName} <span className="text-muted">({leave.employeeNumber})</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Type</dt>
            <dd className="font-medium text-navy">{leave.leaveTypeName}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Période</dt>
            <dd className="text-navy">
              {frDate(leave.startDate)} → {frDate(leave.endDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Jours ouvrés</dt>
            <dd className="font-semibold text-navy">{leave.days}</dd>
          </div>
          {leave.reason && (
            <div className="col-span-2">
              <dt className="text-xs text-muted">Motif de la demande</dt>
              <dd className="text-navy">{leave.reason}</dd>
            </div>
          )}
          {leave.hasFile && (
            <div className="col-span-2">
              <FileLink href={`/hr/leaves/${leave.id}/file`}>Voir le justificatif</FileLink>
            </div>
          )}
        </dl>
        <TextArea
          label="Commentaire (obligatoire pour un refus)"
          rows={3}
          value={note}
          onChange={setNote}
          error={fieldError(error, 'note')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            icon={<X className="size-4" />}
            loading={saving === 'rejected'}
            disabled={saving !== null}
            onClick={() => void decide('rejected')}
          >
            Refuser
          </Button>
          <Button
            type="submit"
            icon={<Check className="size-4" />}
            loading={saving === 'approved'}
            disabled={saving !== null}
          >
            Accorder
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Demandes de congé de l'établissement (à traiter par défaut), avec décision. */
export function LeavesAdmin() {
  const [status, setStatus] = useState('pending');
  const [deciding, setDeciding] = useState<LeaveRequestDto | null>(null);
  const [reload, setReload] = useState(0);

  const columns: DataColumn<LeaveRequestDto>[] = [
    {
      key: 'employee',
      header: 'Employé',
      render: (r) => (
        <div>
          <p className="font-medium text-navy">{r.employeeName}</p>
          <p className="text-xs text-muted">{r.employeeNumber}</p>
        </div>
      ),
    },
    { key: 'type', header: 'Type', render: (r) => r.leaveTypeName },
    {
      key: 'period',
      header: 'Période',
      render: (r) => (
        <span className="whitespace-nowrap">
          {frDate(r.startDate)} → {frDate(r.endDate)}
        </span>
      ),
    },
    {
      key: 'days',
      header: 'Jours',
      align: 'right',
      render: (r) => <span className="tabular-nums">{r.days}</span>,
    },
    {
      key: 'status',
      header: 'Statut',
      render: (r) => (
        <div>
          <LeaveStatusBadge status={r.status} />
          {r.decidedBy && <p className="mt-0.5 text-xs text-muted">par {r.decidedBy}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) =>
        r.can.decide ? (
          <Button
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setDeciding(r);
            }}
          >
            Décider
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable
        endpoint="/hr/leaves"
        columns={columns}
        params={{ status: status || undefined }}
        unit="demande(s)"
        reloadKey={reload}
        searchPlaceholder="Employé, matricule…"
        filters={
          <FilterSelect label="Statut" value={status} onChange={setStatus}>
            <option value="">Tous les statuts</option>
            {LEAVE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LEAVE_STATUS_LABELS[s]}
              </option>
            ))}
          </FilterSelect>
        }
        empty={{
          icon: <CalendarOff className="size-6" />,
          title: status === 'pending' ? 'Aucune demande à traiter' : 'Aucune demande',
          description: 'Les employés demandent leurs congés depuis « Mes congés ».',
        }}
      />
      {deciding && (
        <LeaveDecisionDialog
          leave={deciding}
          onClose={() => setDeciding(null)}
          onDone={() => {
            setDeciding(null);
            setReload((n) => n + 1);
          }}
        />
      )}
    </>
  );
}
