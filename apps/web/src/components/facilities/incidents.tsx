'use client';

import {
  INCIDENT_PRIORITIES,
  INCIDENT_PRIORITY_LABELS,
  INCIDENT_STATUSES,
  INCIDENT_STATUS_LABELS,
  type IncidentDto,
  type IncidentStatusKey,
} from '@educore/validation';
import { AlertTriangle, Megaphone, Wrench } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { DateDisplay } from '@/components/ui/display';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { SelectField } from '@/components/ui/select';
import { Card } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import {
  FileLink,
  IncidentStatusBadge,
  PriorityBadge,
  roomOptionLabel,
  useFacilitiesOptions,
} from './common';
import { PlanMaintenanceDialog } from './maintenance';

function place(i: IncidentDto): string {
  return [i.equipmentLabel, i.roomName, i.campusName].filter(Boolean).join(' · ') || '—';
}

const incidentColumns: DataColumn<IncidentDto>[] = [
  {
    key: 'title',
    header: 'Incident',
    render: (i) => (
      <div>
        <p className="font-medium text-navy">{i.title}</p>
        <p className="text-xs text-muted">{place(i)}</p>
      </div>
    ),
  },
  {
    key: 'priority',
    header: 'Priorité',
    render: (i) => <PriorityBadge priority={i.priority} />,
  },
  {
    key: 'date',
    header: 'Signalé le',
    render: (i) => <DateDisplay value={i.createdAt} withTime />,
  },
  {
    key: 'status',
    header: 'Statut',
    render: (i) => <IncidentStatusBadge status={i.status} />,
  },
];

/** Détail d'un incident ; la logistique y change le statut, répond au déclarant et planifie une intervention. */
function IncidentDialog({
  incident,
  manage,
  onClose,
  onChanged,
}: {
  incident: IncidentDto;
  manage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const closed = incident.status === 'resolved' || incident.status === 'rejected';
  const [status, setStatus] = useState<IncidentStatusKey>(
    incident.status === 'open' ? 'in_progress' : incident.status,
  );
  const [priority, setPriority] = useState(incident.priority);
  const [resolution, setResolution] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const [planning, setPlanning] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await apiFetch(`/facilities/incidents/${incident.id}`, {
      method: 'PUT',
      body: { status, priority, resolution: resolution.trim() || null },
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(
      status === 'resolved' || status === 'rejected'
        ? 'Incident clos : le déclarant est prévenu.'
        : 'Incident mis à jour.',
    );
    onChanged();
  }

  if (planning) {
    return (
      <PlanMaintenanceDialog
        equipment={
          incident.equipmentId
            ? { id: incident.equipmentId, label: incident.equipmentLabel ?? '' }
            : null
        }
        roomId={incident.equipmentId ? null : incident.roomId}
        incidentId={incident.id}
        defaultTitle={incident.title}
        onClose={() => setPlanning(false)}
        onSaved={() => {
          toast.success('Intervention planifiée ; l’incident passe « en cours ».');
          onChanged();
        }}
      />
    );
  }

  return (
    <Dialog open onClose={onClose} title={incident.title} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <IncidentStatusBadge status={incident.status} />
          <PriorityBadge priority={incident.priority} />
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Lieu ou matériel</dt>
            <dd className="text-navy">
              {incident.equipmentId && manage ? (
                <Link
                  href={`/infrastructures/materiel/${incident.equipmentId}`}
                  className="text-primary hover:underline"
                >
                  {incident.equipmentLabel}
                </Link>
              ) : (
                incident.equipmentLabel
              )}
              {incident.equipmentLabel && (incident.roomName || incident.campusName) ? ' · ' : ''}
              {[incident.roomName, incident.campusName].filter(Boolean).join(' · ')}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Signalé</dt>
            <dd className="text-navy">
              par {incident.reportedBy}, le <DateDisplay value={incident.createdAt} withTime />
            </dd>
          </div>
        </dl>
        <p className="whitespace-pre-line rounded-lg bg-surface px-4 py-3 text-sm text-navy">
          {incident.description}
        </p>
        {incident.hasFile && (
          <FileLink href={`/facilities/incidents/${incident.id}/file`}>
            Voir la photo jointe
          </FileLink>
        )}
        {closed && (
          <Alert tone={incident.status === 'resolved' ? 'success' : 'info'}>
            <p className="font-medium">
              {incident.status === 'resolved' ? 'Résolu' : 'Classé sans suite'}
              {incident.resolvedBy ? ` par ${incident.resolvedBy}` : ''}
              {incident.resolvedAt ? (
                <>
                  {' '}
                  le <DateDisplay value={incident.resolvedAt} />
                </>
              ) : null}
            </p>
            {incident.resolution && (
              <p className="mt-1 whitespace-pre-line">{incident.resolution}</p>
            )}
          </Alert>
        )}

        {manage && !closed && (
          <form onSubmit={submit} className="space-y-4 border-t border-line pt-4" noValidate>
            <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Statut"
                value={status}
                onChange={(e) => setStatus(e.target.value as IncidentStatusKey)}
              >
                {INCIDENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {INCIDENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Priorité"
                value={priority}
                onChange={(e) => setPriority(e.target.value as typeof priority)}
              >
                {INCIDENT_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {INCIDENT_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </SelectField>
              {(status === 'resolved' || status === 'rejected') && (
                <div className="sm:col-span-2">
                  <TextArea
                    label="Réponse au déclarant *"
                    value={resolution}
                    onChange={setResolution}
                    error={fieldError(error, 'resolution')}
                    hint="Ce qui a été fait, ou pourquoi l’incident est classé sans suite."
                    rows={3}
                  />
                </div>
              )}
            </fieldset>
            {error && !error.details && <Alert tone="error">{error.message}</Alert>}
            <div className="flex flex-wrap justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                icon={<Wrench className="size-4" />}
                onClick={() => setPlanning(true)}
                disabled={!incident.equipmentId && !incident.roomId}
                title={
                  !incident.equipmentId && !incident.roomId
                    ? 'Aucun matériel ni salle désignés'
                    : undefined
                }
              >
                Planifier une intervention
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Fermer
                </Button>
                <Button type="submit" loading={saving}>
                  Enregistrer
                </Button>
              </div>
            </div>
          </form>
        )}
        {(!manage || closed) && (
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Fermer
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** Incidents à traiter par la logistique : ouverts et en cours d'abord. */
export function IncidentsAdmin() {
  const [state, setState] = useState('open');
  const [priority, setPriority] = useState('');
  const [selected, setSelected] = useState<IncidentDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const isStatus = (INCIDENT_STATUSES as readonly string[]).includes(state);

  return (
    <>
      <DataTable
        endpoint="/facilities/incidents"
        columns={[
          ...incidentColumns.slice(0, 1),
          { key: 'reporter', header: 'Déclarant', render: (i) => i.reportedBy },
          ...incidentColumns.slice(1),
        ]}
        params={{
          state: state === 'open' ? 'open' : undefined,
          status: isStatus ? state : undefined,
          priority: priority || undefined,
        }}
        reloadKey={reloadKey}
        unit="incident(s)"
        searchPlaceholder="Titre, description, salle…"
        onRowClick={setSelected}
        filters={
          <>
            <FilterSelect label="Statut" value={state} onChange={setState}>
              <option value="open">À traiter (ouverts et en cours)</option>
              <option value="">Tous les statuts</option>
              {INCIDENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {INCIDENT_STATUS_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Priorité" value={priority} onChange={setPriority}>
              <option value="">Toutes les priorités</option>
              {INCIDENT_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {INCIDENT_PRIORITY_LABELS[p]}
                </option>
              ))}
            </FilterSelect>
          </>
        }
        empty={{
          icon: <AlertTriangle className="size-6" />,
          title: 'Aucun incident',
          description: 'Les signalements du personnel apparaîtront ici.',
        }}
      />
      {selected && (
        <IncidentDialog
          incident={selected}
          manage
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}

/** Formulaire de signalement : lieu (campus, salle, matériel de la salle), priorité, description, photo. */
function ReportIncident({ onReported }: { onReported: () => void }) {
  const toast = useToast();
  const options = useFacilitiesOptions();
  const [form, setForm] = useState({
    campusId: '',
    roomId: '',
    equipmentId: '',
    priority: 'normal',
    title: '',
    description: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const campuses = options.data?.campuses ?? [];
  const campusId = form.campusId || (campuses.length === 1 ? campuses[0]!.id : '');
  const rooms = (options.data?.rooms ?? []).filter((r) => !campusId || r.campusId === campusId);
  const equipment = useApi<Array<{ id: string; label: string }>>(
    form.roomId ? `/facilities/equipment-lookup?roomId=${form.roomId}` : null,
  );
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const data = new FormData();
    data.set('title', form.title);
    data.set('description', form.description);
    data.set('priority', form.priority);
    if (campusId) data.set('campusId', campusId);
    if (form.roomId) data.set('roomId', form.roomId);
    if (form.equipmentId) data.set('equipmentId', form.equipmentId);
    if (file) data.set('file', file);
    const result = await apiForm('/facilities/incidents', data);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Incident signalé : la logistique est prévenue.');
    setForm((f) => ({
      ...f,
      roomId: '',
      equipmentId: '',
      priority: 'normal',
      title: '',
      description: '',
    }));
    setFile(null);
    setFormKey((k) => k + 1);
    onReported();
  }

  return (
    <Card
      title="Signaler un incident"
      description="Panne, casse, fuite, climatisation… La logistique reçoit votre signalement et vous répond ici."
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          {campuses.length > 1 && (
            <SelectField
              label="Campus"
              value={campusId}
              onChange={(e) =>
                setForm((f) => ({ ...f, campusId: e.target.value, roomId: '', equipmentId: '' }))
              }
              error={fieldError(error, 'campusId')}
            >
              <option value="">Choisir un campus</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          )}
          <SelectField
            label="Salle"
            value={form.roomId}
            onChange={(e) => setForm((f) => ({ ...f, roomId: e.target.value, equipmentId: '' }))}
            error={fieldError(error, 'roomId')}
          >
            <option value="">Hors salle (couloir, extérieur…)</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {roomOptionLabel(r)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Matériel concerné"
            value={form.equipmentId}
            onChange={(e) => set('equipmentId')(e.target.value)}
            error={fieldError(error, 'equipmentId')}
          >
            <option value="">
              {form.roomId ? 'Aucun en particulier' : 'Choisissez d’abord une salle'}
            </option>
            {(form.roomId ? (equipment.data ?? []) : []).map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Priorité"
            value={form.priority}
            onChange={(e) => set('priority')(e.target.value)}
          >
            {INCIDENT_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {INCIDENT_PRIORITY_LABELS[p]}
              </option>
            ))}
          </SelectField>
          <div className="sm:col-span-2">
            <Field
              label="Titre *"
              value={form.title}
              onChange={(e) => set('title')(e.target.value)}
              error={fieldError(error, 'title')}
              hint="Ex. « Vidéoprojecteur de l’amphi 1 en panne »"
            />
          </div>
          <div className="sm:col-span-2">
            <TextArea
              label="Description *"
              value={form.description}
              onChange={set('description')}
              error={fieldError(error, 'description')}
              rows={4}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="incident-photo" className="block text-sm font-medium text-navy">
              Photo (facultative)
            </label>
            <input
              key={formKey}
              id="incident-photo"
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-primary-light file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
            />
            <p className="text-sm text-muted">Image (PNG, JPEG, WebP) ou PDF, 10 Mo au plus.</p>
          </div>
        </fieldset>
        {error && (
          <Alert tone="error">
            {error.details ? 'Corrigez les champs signalés.' : error.message}
          </Alert>
        )}
        <div className="flex justify-end">
          <Button type="submit" loading={saving} icon={<Megaphone className="size-4" />}>
            Signaler
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Page « Incidents » du personnel : signaler, puis suivre ses signalements et la réponse reçue. */
export function MyIncidents() {
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<IncidentDto | null>(null);
  return (
    <div className="space-y-6">
      <ReportIncident onReported={() => setReloadKey((k) => k + 1)} />
      <Card title="Mes signalements">
        <DataTable
          endpoint="/facilities/incidents/mine"
          columns={incidentColumns}
          reloadKey={reloadKey}
          unit="signalement(s)"
          searchPlaceholder="Rechercher…"
          onRowClick={setSelected}
          empty={{
            icon: <AlertTriangle className="size-6" />,
            title: 'Aucun signalement',
            description: 'Vos signalements et les réponses de la logistique apparaîtront ici.',
          }}
        />
      </Card>
      {selected && (
        <IncidentDialog
          incident={selected}
          manage={false}
          onClose={() => setSelected(null)}
          onChanged={() => setSelected(null)}
        />
      )}
    </div>
  );
}
