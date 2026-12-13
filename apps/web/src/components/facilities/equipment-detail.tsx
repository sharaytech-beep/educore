'use client';

import {
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_CONDITIONS,
  EQUIPMENT_CONDITION_LABELS,
  EQUIPMENT_STATUSES,
  EQUIPMENT_STATUS_LABELS,
  MAINTENANCE_KIND_LABELS,
  type EquipmentDetailDto,
  type EquipmentStatusKey,
  type MaintenanceJobDto,
} from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { History, Pencil, RefreshCw, Wrench } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DateDisplay } from '@/components/ui/display';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import {
  EquipmentDialog,
  EquipmentStatusBadge,
  IncidentStatusBadge,
  MaintenanceStatusBadge,
  PriorityBadge,
  frDate,
} from './common';
import { CloseMaintenanceDialog, PlanMaintenanceDialog } from './maintenance';

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-navy">{children || '—'}</dd>
    </div>
  );
}

/** Changement d'état : en service, en réparation, hors service, ou réforme (date et motif). */
function StatusDialog({
  equipment,
  onClose,
  onSaved,
}: {
  equipment: EquipmentDetailDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [status, setStatus] = useState<EquipmentStatusKey>(equipment.status);
  const [condition, setCondition] = useState(equipment.condition);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const disposing = status === 'disposed';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await apiFetch(`/facilities/equipment/${equipment.id}/status`, {
      method: 'POST',
      body: { status, condition, date: disposing ? date : undefined, note: note.trim() || null },
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(disposing ? 'Matériel réformé.' : 'État enregistré.');
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title={`État de ${equipment.inventoryNumber}`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Statut"
            value={status}
            onChange={(e) => setStatus(e.target.value as EquipmentStatusKey)}
          >
            {EQUIPMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {EQUIPMENT_STATUS_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="État physique"
            value={condition}
            onChange={(e) => setCondition(e.target.value as typeof condition)}
          >
            {EQUIPMENT_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {EQUIPMENT_CONDITION_LABELS[c]}
              </option>
            ))}
          </SelectField>
          {disposing && (
            <Field
              label="Date de réforme *"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              error={fieldError(error, 'date')}
            />
          )}
          <div className="sm:col-span-2">
            <TextArea
              label={disposing ? 'Motif de la réforme *' : 'Commentaire'}
              value={note}
              onChange={setNote}
              error={fieldError(error, 'note')}
              rows={3}
            />
          </div>
        </fieldset>
        {disposing && (
          <Alert tone="warning">
            Un matériel réformé sort de l’inventaire actif et ne peut plus être modifié ; sa fiche
            et son historique restent consultables.
          </Alert>
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving} variant={disposing ? 'danger' : 'primary'}>
            {disposing ? 'Réformer' : 'Enregistrer'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Fiche d'un matériel : description, achat et garantie, historique, interventions et incidents liés. */
export function EquipmentDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<EquipmentDetailDto>(
    `/facilities/equipment/${id}`,
  );
  const [dialog, setDialog] = useState<'edit' | 'status' | 'plan' | null>(null);
  const [closing, setClosing] = useState<MaintenanceJobDto | null>(null);
  const toast = useToast();

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const disposed = data.status === 'disposed';
  const done = () => {
    setDialog(null);
    setClosing(null);
    reload();
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-primary">{data.inventoryNumber}</p>
            <h2 className="mt-0.5 text-xl font-semibold text-navy">{data.name}</h2>
            <p className="mt-1 text-sm text-muted">
              {EQUIPMENT_CATEGORY_LABELS[data.category]}
              {data.brand ? ` · ${data.brand}${data.model ? ` ${data.model}` : ''}` : ''}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <EquipmentStatusBadge status={data.status} />
            </div>
          </div>
          {!disposed && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                icon={<Pencil className="size-4" />}
                onClick={() => setDialog('edit')}
              >
                Modifier
              </Button>
              <Button
                variant="secondary"
                icon={<RefreshCw className="size-4" />}
                onClick={() => setDialog('status')}
              >
                Changer l’état
              </Button>
              <Button icon={<Wrench className="size-4" />} onClick={() => setDialog('plan')}>
                Planifier une intervention
              </Button>
            </div>
          )}
        </div>
        <dl className="mt-6 grid gap-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Emplacement">
            {data.roomName ?? 'En réserve'}
            {data.buildingName ? ` · ${data.buildingName}` : ''}
            <span className="block text-xs text-muted">{data.campusName}</span>
          </Info>
          <Info label="Attribué à">{data.assignedUserName}</Info>
          <Info label="État physique">{EQUIPMENT_CONDITION_LABELS[data.condition]}</Info>
          <Info label="Numéro de série">{data.serialNumber}</Info>
          <Info label="Achat">
            {data.purchasedOn ? frDate(data.purchasedOn) : ''}
            {data.purchaseCost !== null && (
              <span className="block">{formatFcfa(data.purchaseCost)}</span>
            )}
          </Info>
          <Info label="Fournisseur">{data.supplier}</Info>
          <Info label="Fin de garantie">
            {data.warrantyEndsOn ? frDate(data.warrantyEndsOn) : ''}
          </Info>
          {disposed && (
            <Info label="Réformé">
              le {frDate(data.disposedOn)}
              <span className="block text-xs text-muted">{data.disposalReason}</span>
            </Info>
          )}
        </dl>
        {data.notes && (
          <p className="mt-4 whitespace-pre-line rounded-lg bg-surface px-4 py-3 text-sm text-navy">
            {data.notes}
          </p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Interventions">
          {data.maintenance.length === 0 ? (
            <EmptyState title="Aucune intervention" icon={<Wrench className="size-5" />}>
              Aucune maintenance enregistrée pour ce matériel.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {data.maintenance.map((j) => (
                <li key={j.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-navy">{j.title}</p>
                    <p className="text-xs text-muted">
                      {MAINTENANCE_KIND_LABELS[j.kind]} · prévue le {frDate(j.scheduledOn)}
                      {j.completedOn ? ` · réalisée le ${frDate(j.completedOn)}` : ''}
                      {j.cost !== null ? ` · ${formatFcfa(j.cost)}` : ''}
                    </p>
                    {j.report && <p className="mt-1 text-sm text-navy">{j.report}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <MaintenanceStatusBadge status={j.status} overdue={j.overdue} />
                    {j.status === 'planned' && (
                      <Button size="sm" variant="secondary" onClick={() => setClosing(j)}>
                        Clôturer
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Incidents signalés">
          {data.incidents.length === 0 ? (
            <EmptyState title="Aucun incident" icon={<Wrench className="size-5" />}>
              Personne n’a signalé de problème sur ce matériel.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {data.incidents.map((i) => (
                <li key={i.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-navy">{i.title}</p>
                    <div className="flex gap-1">
                      <PriorityBadge priority={i.priority} />
                      <IncidentStatusBadge status={i.status} />
                    </div>
                  </div>
                  <p className="text-xs text-muted">
                    {i.reportedBy}, <DateDisplay value={i.createdAt} />
                  </p>
                  {i.resolution && <p className="mt-1 text-sm text-navy">{i.resolution}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card
        title="Historique"
        description="Création, déplacements, attributions, changements d’état."
      >
        {data.events.length === 0 ? (
          <EmptyState title="Aucun événement" icon={<History className="size-5" />} />
        ) : (
          <ol className="space-y-3 border-l-2 border-primary-light pl-4">
            {data.events.map((ev) => (
              <li key={ev.id} className="relative">
                <span
                  className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-primary ring-2 ring-white"
                  aria-hidden
                />
                <p className="text-sm text-navy">{ev.summary}</p>
                <p className="text-xs text-muted">
                  <DateDisplay value={ev.createdAt} withTime />
                  {ev.author ? ` · ${ev.author}` : ''}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Card>

      {dialog === 'edit' && (
        <EquipmentDialog
          equipment={data}
          onClose={() => setDialog(null)}
          onSaved={() => {
            toast.success('Fiche du matériel enregistrée.');
            done();
          }}
        />
      )}
      {dialog === 'status' && (
        <StatusDialog equipment={data} onClose={() => setDialog(null)} onSaved={done} />
      )}
      {dialog === 'plan' && (
        <PlanMaintenanceDialog
          equipment={{ id: data.id, label: `${data.inventoryNumber} · ${data.name}` }}
          onClose={() => setDialog(null)}
          onSaved={() => {
            toast.success('Intervention planifiée.');
            done();
          }}
        />
      )}
      {closing && (
        <CloseMaintenanceDialog job={closing} onClose={() => setClosing(null)} onSaved={done} />
      )}
    </div>
  );
}
