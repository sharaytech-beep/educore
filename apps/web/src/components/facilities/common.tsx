'use client';

import {
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_CONDITIONS,
  EQUIPMENT_CONDITION_LABELS,
  EQUIPMENT_STATUS_LABELS,
  INCIDENT_PRIORITY_LABELS,
  INCIDENT_STATUS_LABELS,
  MAINTENANCE_STATUS_LABELS,
  floorLabel,
  type EquipmentDetailDto,
  type EquipmentRowDto,
  type EquipmentStatusKey,
  type FacilitiesOptionsDto,
  type IncidentPriorityKey,
  type IncidentStatusKey,
  type MaintenanceStatusKey,
  type PaginatedResult,
} from '@educore/validation';
import { AlertTriangle, LayoutDashboard, Monitor, Wrench } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SectionTabs } from '@/components/ui/section-tabs';
import { SelectField } from '@/components/ui/select';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Date AAAA-MM-JJ affichée à la française : « 12/12/2026 ». */
export function frDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const EQUIPMENT_TONES: Record<EquipmentStatusKey, Tone> = {
  in_service: 'success',
  in_repair: 'warning',
  out_of_service: 'danger',
  disposed: 'neutral',
};
export function EquipmentStatusBadge({ status }: { status: EquipmentStatusKey }) {
  return <Badge tone={EQUIPMENT_TONES[status]}>{EQUIPMENT_STATUS_LABELS[status]}</Badge>;
}

const INCIDENT_TONES: Record<IncidentStatusKey, Tone> = {
  open: 'warning',
  in_progress: 'info',
  resolved: 'success',
  rejected: 'neutral',
};
export function IncidentStatusBadge({ status }: { status: IncidentStatusKey }) {
  return <Badge tone={INCIDENT_TONES[status]}>{INCIDENT_STATUS_LABELS[status]}</Badge>;
}

const PRIORITY_TONES: Record<IncidentPriorityKey, Tone> = {
  low: 'neutral',
  normal: 'info',
  high: 'warning',
  urgent: 'danger',
};
export function PriorityBadge({ priority }: { priority: IncidentPriorityKey }) {
  return <Badge tone={PRIORITY_TONES[priority]}>{INCIDENT_PRIORITY_LABELS[priority]}</Badge>;
}

const MAINTENANCE_TONES: Record<MaintenanceStatusKey, Tone> = {
  planned: 'info',
  done: 'success',
  cancelled: 'neutral',
};
export function MaintenanceStatusBadge({
  status,
  overdue,
}: {
  status: MaintenanceStatusKey;
  overdue?: boolean;
}) {
  return overdue ? (
    <Badge tone="danger">En retard</Badge>
  ) : (
    <Badge tone={MAINTENANCE_TONES[status]}>{MAINTENANCE_STATUS_LABELS[status]}</Badge>
  );
}

/** Onglets de la logistique. */
export function FacilitiesTabs() {
  return (
    <SectionTabs
      label="Infrastructures"
      tabs={[
        { href: '/infrastructures', label: 'Vue d’ensemble', icon: LayoutDashboard },
        { href: '/infrastructures/materiel', label: 'Matériel', icon: Monitor },
        { href: '/infrastructures/maintenance', label: 'Maintenance', icon: Wrench },
        { href: '/infrastructures/incidents', label: 'Incidents', icon: AlertTriangle },
      ]}
    />
  );
}

/** Salle avec son bâtiment et son étage : « Amphi 1 — Pavillon A, 1er étage ». */
export function roomOptionLabel(room: FacilitiesOptionsDto['rooms'][number]): string {
  const where = [room.building, room.floor !== null ? floorLabel(room.floor) : '']
    .filter(Boolean)
    .join(', ');
  return where ? `${room.name} — ${where}` : room.name;
}

export function useFacilitiesOptions() {
  return useApi<FacilitiesOptionsDto>('/facilities/options');
}

/** Affiche un fichier protégé de l'API dans un nouvel onglet. */
export function FileLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={`/api/v1${href}`}
      target="_blank"
      rel="noopener noreferrer"
      className="text-sm font-medium text-primary hover:underline"
    >
      {children}
    </a>
  );
}

/**
 * Recherche d'un matériel de l'inventaire (numéro, nom, numéro de série) : les 10 premiers résultats sont
 * proposés dans la liste.
 */
export function EquipmentPicker({
  value,
  onChange,
  error,
  initialLabel,
}: {
  value: string;
  onChange: (id: string) => void;
  error?: string;
  initialLabel?: string | null;
}) {
  const [q, setQ] = useState('');
  const results = useApi<PaginatedResult<EquipmentRowDto>>(
    `/facilities/equipment?pageSize=10${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`,
  );
  const rows = results.data?.data ?? [];
  const known = rows.some((r) => r.id === value);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Field
        label="Rechercher un matériel"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        hint="Numéro d’inventaire, nom ou numéro de série"
      />
      <SelectField
        label="Matériel"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        error={error}
      >
        <option value="">Aucun</option>
        {value && !known && <option value={value}>{initialLabel ?? 'Matériel choisi'}</option>}
        {rows.map((r) => (
          <option key={r.id} value={r.id}>
            {r.inventoryNumber} · {r.name}
            {r.roomName ? ` (${r.roomName})` : ''}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

type EquipmentForm = Record<
  | 'name'
  | 'category'
  | 'brand'
  | 'model'
  | 'serialNumber'
  | 'campusId'
  | 'roomId'
  | 'assignedUserId'
  | 'condition'
  | 'purchasedOn'
  | 'purchaseCost'
  | 'supplier'
  | 'warrantyEndsOn'
  | 'notes',
  string
>;

const orNull = (v: string) => (v.trim() === '' ? null : v.trim());

/**
 * Fiche d'un matériel, en deux étapes : description et emplacement, puis achat et garantie. Le numéro
 * d'inventaire est attribué par le serveur ; un déplacement ou une attribution s'inscrit dans l'historique.
 */
export function EquipmentDialog({
  equipment,
  onClose,
  onSaved,
}: {
  equipment?: EquipmentDetailDto | null;
  onClose: () => void;
  onSaved: (row: EquipmentDetailDto) => void;
}) {
  const options = useFacilitiesOptions();
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState<EquipmentForm>({
    name: equipment?.name ?? '',
    category: equipment?.category ?? 'computer',
    brand: equipment?.brand ?? '',
    model: equipment?.model ?? '',
    serialNumber: equipment?.serialNumber ?? '',
    campusId: equipment?.campusId ?? '',
    roomId: equipment?.roomId ?? '',
    assignedUserId: equipment?.assignedUserId ?? '',
    condition: equipment?.condition ?? 'new',
    purchasedOn: equipment?.purchasedOn ?? '',
    purchaseCost:
      equipment?.purchaseCost === null || !equipment ? '' : String(equipment.purchaseCost),
    supplier: equipment?.supplier ?? '',
    warrantyEndsOn: equipment?.warrantyEndsOn ?? '',
    notes: equipment?.notes ?? '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof EquipmentForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const campusId = form.campusId || options.data?.campuses[0]?.id || '';
  const rooms = (options.data?.rooms ?? []).filter((r) => r.campusId === campusId);
  const stepOneFields = ['name', 'category', 'campusId', 'roomId', 'assignedUserId', 'brand'];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step === 1) {
      setStep(2);
      return;
    }
    setSaving(true);
    setError(null);
    const body = {
      name: form.name,
      category: form.category,
      brand: orNull(form.brand),
      model: orNull(form.model),
      serialNumber: orNull(form.serialNumber),
      campusId,
      roomId: orNull(form.roomId),
      assignedUserId: orNull(form.assignedUserId),
      condition: form.condition,
      purchasedOn: orNull(form.purchasedOn),
      purchaseCost: form.purchaseCost.trim() === '' ? null : Number(form.purchaseCost),
      supplier: orNull(form.supplier),
      warrantyEndsOn: orNull(form.warrantyEndsOn),
      notes: orNull(form.notes),
    };
    const result = await apiFetch<EquipmentDetailDto>(
      equipment ? `/facilities/equipment/${equipment.id}` : '/facilities/equipment',
      { method: equipment ? 'PUT' : 'POST', body },
    );
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      if ((result.error.details ?? []).some((d) => stepOneFields.includes(d.path))) {
        setStep(1);
      }
      return;
    }
    onSaved(result.data);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      wide
      title={equipment ? `Modifier ${equipment.inventoryNumber}` : 'Nouveau matériel'}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          Étape {step} sur 2 · {step === 1 ? 'Description et emplacement' : 'Achat et garantie'}
        </p>
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          {step === 1 ? (
            <>
              <Field
                label="Désignation *"
                value={form.name}
                onChange={(e) => set('name')(e.target.value)}
                error={fieldError(error, 'name')}
              />
              <SelectField
                label="Catégorie *"
                value={form.category}
                onChange={(e) => set('category')(e.target.value)}
                error={fieldError(error, 'category')}
              >
                {EQUIPMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EQUIPMENT_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </SelectField>
              <Field
                label="Marque"
                value={form.brand}
                onChange={(e) => set('brand')(e.target.value)}
                error={fieldError(error, 'brand')}
              />
              <Field
                label="Modèle"
                value={form.model}
                onChange={(e) => set('model')(e.target.value)}
                error={fieldError(error, 'model')}
              />
              <Field
                label="Numéro de série"
                value={form.serialNumber}
                onChange={(e) => set('serialNumber')(e.target.value)}
                error={fieldError(error, 'serialNumber')}
              />
              <SelectField
                label="État"
                value={form.condition}
                onChange={(e) => set('condition')(e.target.value)}
              >
                {EQUIPMENT_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {EQUIPMENT_CONDITION_LABELS[c]}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Campus *"
                value={campusId}
                onChange={(e) => setForm((f) => ({ ...f, campusId: e.target.value, roomId: '' }))}
                error={fieldError(error, 'campusId')}
              >
                {options.data?.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Salle"
                value={form.roomId}
                onChange={(e) => set('roomId')(e.target.value)}
                error={fieldError(error, 'roomId')}
              >
                <option value="">En réserve (sans salle)</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {roomOptionLabel(r)}
                  </option>
                ))}
              </SelectField>
              <div className="sm:col-span-2">
                <SelectField
                  label="Attribué à"
                  value={form.assignedUserId}
                  onChange={(e) => set('assignedUserId')(e.target.value)}
                  error={fieldError(error, 'assignedUserId')}
                >
                  <option value="">Personne (matériel collectif)</option>
                  {options.data?.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · {a.email}
                    </option>
                  ))}
                </SelectField>
              </div>
            </>
          ) : (
            <>
              <Field
                label="Date d’achat"
                type="date"
                value={form.purchasedOn}
                onChange={(e) => set('purchasedOn')(e.target.value)}
                error={fieldError(error, 'purchasedOn')}
              />
              <Field
                label="Prix d’achat (FCFA)"
                type="number"
                min={0}
                step={1}
                value={form.purchaseCost}
                onChange={(e) => set('purchaseCost')(e.target.value)}
                error={fieldError(error, 'purchaseCost')}
              />
              <Field
                label="Fournisseur"
                value={form.supplier}
                onChange={(e) => set('supplier')(e.target.value)}
                error={fieldError(error, 'supplier')}
              />
              <Field
                label="Fin de garantie"
                type="date"
                value={form.warrantyEndsOn}
                onChange={(e) => set('warrantyEndsOn')(e.target.value)}
                error={fieldError(error, 'warrantyEndsOn')}
              />
              <div className="sm:col-span-2">
                <TextArea
                  label="Remarques"
                  value={form.notes}
                  onChange={set('notes')}
                  error={fieldError(error, 'notes')}
                  rows={3}
                />
              </div>
            </>
          )}
        </fieldset>
        {error && (
          <Alert tone="error">
            {error.details ? 'Corrigez les champs signalés.' : error.message}
          </Alert>
        )}
        <div className="flex justify-between gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <div className="flex gap-2">
            {step === 2 && (
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                Retour
              </Button>
            )}
            <Button type="submit" loading={saving}>
              {step === 1 ? 'Suivant' : 'Enregistrer'}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
