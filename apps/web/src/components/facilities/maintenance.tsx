'use client';

import {
  MAINTENANCE_KINDS,
  MAINTENANCE_KIND_LABELS,
  MAINTENANCE_STATUSES,
  MAINTENANCE_STATUS_LABELS,
  type MaintenanceJobDto,
} from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { Plus, Wrench } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import {
  EquipmentPicker,
  MaintenanceStatusBadge,
  frDate,
  roomOptionLabel,
  useFacilitiesOptions,
} from './common';

const today = () => new Date().toISOString().slice(0, 10);
const orNull = (v: string) => (v.trim() === '' ? null : v.trim());

/**
 * Planification d'une intervention sur un matériel ou une salle. Une intervention corrective met le matériel en
 * réparation ; liée à un incident, elle le passe « en cours ».
 */
export function PlanMaintenanceDialog({
  equipment,
  roomId: presetRoom,
  incidentId,
  defaultTitle = '',
  onClose,
  onSaved,
}: {
  /** Matériel imposé (fiche du matériel ou incident). */
  equipment?: { id: string; label: string } | null;
  roomId?: string | null;
  incidentId?: string;
  defaultTitle?: string;
  onClose: () => void;
  onSaved: (job: MaintenanceJobDto) => void;
}) {
  const options = useFacilitiesOptions();
  const [target, setTarget] = useState<'equipment' | 'room'>(
    equipment || !presetRoom ? 'equipment' : 'room',
  );
  const [form, setForm] = useState({
    equipmentId: equipment?.id ?? '',
    roomId: presetRoom ?? '',
    kind: incidentId ? 'corrective' : 'preventive',
    title: defaultTitle,
    scheduledOn: today(),
    provider: '',
    cost: '',
    report: '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await apiFetch<MaintenanceJobDto>('/facilities/maintenance', {
      method: 'POST',
      body: {
        equipmentId: target === 'equipment' ? orNull(form.equipmentId) : null,
        roomId: target === 'room' ? orNull(form.roomId) : null,
        incidentId: incidentId ?? null,
        kind: form.kind,
        title: form.title,
        scheduledOn: form.scheduledOn,
        provider: orNull(form.provider),
        cost: form.cost.trim() === '' ? null : Number(form.cost),
        report: orNull(form.report),
      },
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  return (
    <Dialog open onClose={onClose} title="Planifier une intervention" wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          {equipment ? (
            <p className="text-sm text-navy sm:col-span-2">
              Matériel : <span className="font-medium">{equipment.label}</span>
            </p>
          ) : (
            <>
              <SelectField
                label="Intervention sur"
                value={target}
                onChange={(e) => setTarget(e.target.value as 'equipment' | 'room')}
              >
                <option value="equipment">Un matériel</option>
                <option value="room">Une salle</option>
              </SelectField>
              <div />
              <div className="sm:col-span-2">
                {target === 'equipment' ? (
                  <EquipmentPicker
                    value={form.equipmentId}
                    onChange={set('equipmentId')}
                    error={fieldError(error, 'equipmentId')}
                  />
                ) : (
                  <SelectField
                    label="Salle *"
                    value={form.roomId}
                    onChange={(e) => set('roomId')(e.target.value)}
                    error={fieldError(error, 'roomId') ?? fieldError(error, 'equipmentId')}
                  >
                    <option value="">Choisir une salle</option>
                    {options.data?.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {roomOptionLabel(r)}
                      </option>
                    ))}
                  </SelectField>
                )}
              </div>
            </>
          )}
          <SelectField
            label="Type *"
            value={form.kind}
            onChange={(e) => set('kind')(e.target.value)}
            error={fieldError(error, 'kind')}
          >
            {MAINTENANCE_KINDS.map((k) => (
              <option key={k} value={k}>
                {MAINTENANCE_KIND_LABELS[k]}
              </option>
            ))}
          </SelectField>
          <Field
            label="Date prévue *"
            type="date"
            value={form.scheduledOn}
            onChange={(e) => set('scheduledOn')(e.target.value)}
            error={fieldError(error, 'scheduledOn')}
          />
          <div className="sm:col-span-2">
            <Field
              label="Objet de l’intervention *"
              value={form.title}
              onChange={(e) => set('title')(e.target.value)}
              error={fieldError(error, 'title')}
            />
          </div>
          <Field
            label="Prestataire"
            value={form.provider}
            onChange={(e) => set('provider')(e.target.value)}
            error={fieldError(error, 'provider')}
          />
          <Field
            label="Coût prévu (FCFA)"
            type="number"
            min={0}
            step={1}
            value={form.cost}
            onChange={(e) => set('cost')(e.target.value)}
            error={fieldError(error, 'cost')}
          />
        </fieldset>
        {form.kind === 'corrective' && (target === 'equipment' || equipment) && (
          <p className="text-xs text-muted">
            Une intervention corrective met le matériel « en réparation » jusqu’à sa clôture.
          </p>
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Planifier
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Clôture d'une intervention : réalisée (date, coût, compte rendu, état du matériel) ou annulée. */
export function CloseMaintenanceDialog({
  job,
  onClose,
  onSaved,
}: {
  job: MaintenanceJobDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    status: 'done',
    completedOn: today(),
    cost: job.cost === null ? '' : String(job.cost),
    report: job.report ?? '',
    equipmentStatus: 'in_service',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const done = form.status === 'done';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await apiFetch(`/facilities/maintenance/${job.id}/close`, {
      method: 'POST',
      body: done
        ? {
            status: 'done',
            completedOn: form.completedOn,
            cost: form.cost.trim() === '' ? null : Number(form.cost),
            report: orNull(form.report),
            ...(job.equipmentId ? { equipmentStatus: form.equipmentStatus } : {}),
          }
        : { status: 'cancelled', report: orNull(form.report) },
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(done ? 'Intervention réalisée.' : 'Intervention annulée.');
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title={`Clôturer : ${job.title}`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Issue"
            value={form.status}
            onChange={(e) => set('status')(e.target.value)}
          >
            <option value="done">Réalisée</option>
            <option value="cancelled">Annulée</option>
          </SelectField>
          {done && (
            <Field
              label="Réalisée le *"
              type="date"
              value={form.completedOn}
              onChange={(e) => set('completedOn')(e.target.value)}
              error={fieldError(error, 'completedOn')}
            />
          )}
          {done && (
            <Field
              label="Coût réel (FCFA)"
              type="number"
              min={0}
              step={1}
              value={form.cost}
              onChange={(e) => set('cost')(e.target.value)}
              error={fieldError(error, 'cost')}
            />
          )}
          {done && job.equipmentId && (
            <SelectField
              label="État du matériel après"
              value={form.equipmentStatus}
              onChange={(e) => set('equipmentStatus')(e.target.value)}
            >
              <option value="in_service">Remis en service</option>
              <option value="out_of_service">Hors service</option>
            </SelectField>
          )}
          <div className="sm:col-span-2">
            <TextArea
              label={done ? 'Compte rendu' : 'Motif de l’annulation'}
              value={form.report}
              onChange={set('report')}
              error={fieldError(error, 'report')}
              rows={3}
            />
          </div>
        </fieldset>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Retour
          </Button>
          <Button type="submit" loading={saving} variant={done ? 'primary' : 'danger'}>
            {done ? 'Enregistrer la réalisation' : 'Annuler l’intervention'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Interventions : planifiées d'abord, filtre « en retard », clôture depuis la liste. */
export function MaintenanceList() {
  const [status, setStatus] = useState('planned');
  const [overdue, setOverdue] = useState('');
  const [planning, setPlanning] = useState(false);
  const [closing, setClosing] = useState<MaintenanceJobDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  const columns: DataColumn<MaintenanceJobDto>[] = [
    {
      key: 'title',
      header: 'Intervention',
      render: (j) => (
        <div>
          <p className="font-medium text-navy">{j.title}</p>
          <p className="text-xs text-muted">
            {MAINTENANCE_KIND_LABELS[j.kind]}
            {j.provider ? ` · ${j.provider}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Matériel ou salle',
      render: (j) =>
        j.equipmentId ? (
          <Link
            href={`/infrastructures/materiel/${j.equipmentId}`}
            className="text-primary hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {j.equipmentLabel}
          </Link>
        ) : (
          (j.roomName ?? '—')
        ),
    },
    {
      key: 'date',
      header: 'Date',
      render: (j) => (
        <div className="text-sm">
          <p className="text-navy">Prévue le {frDate(j.scheduledOn)}</p>
          {j.completedOn && (
            <p className="text-xs text-muted">Réalisée le {frDate(j.completedOn)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'cost',
      header: 'Coût',
      align: 'right',
      render: (j) => (j.cost === null ? '—' : formatFcfa(j.cost)),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (j) => <MaintenanceStatusBadge status={j.status} overdue={j.overdue} />,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (j) =>
        j.status === 'planned' ? (
          <Button size="sm" variant="secondary" onClick={() => setClosing(j)}>
            Clôturer
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable
        endpoint="/facilities/maintenance"
        columns={columns}
        params={{ status: status || undefined, overdue: overdue || undefined }}
        reloadKey={reloadKey}
        unit="intervention(s)"
        searchPlaceholder="Objet, prestataire, matériel…"
        filters={
          <>
            <FilterSelect label="Statut" value={status} onChange={setStatus}>
              <option value="">Tous les statuts</option>
              {MAINTENANCE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {MAINTENANCE_STATUS_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Retard" value={overdue} onChange={setOverdue}>
              <option value="">Toutes les dates</option>
              <option value="true">En retard</option>
            </FilterSelect>
          </>
        }
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setPlanning(true)}>
            Planifier une intervention
          </Button>
        }
        empty={{
          icon: <Wrench className="size-6" />,
          title: 'Aucune intervention',
          description:
            'Planifiez les visites préventives et les réparations du matériel et des salles.',
        }}
      />
      {planning && (
        <PlanMaintenanceDialog
          onClose={() => setPlanning(false)}
          onSaved={() => {
            setPlanning(false);
            reload();
          }}
        />
      )}
      {closing && (
        <CloseMaintenanceDialog
          job={closing}
          onClose={() => setClosing(null)}
          onSaved={() => {
            setClosing(null);
            reload();
          }}
        />
      )}
    </>
  );
}
