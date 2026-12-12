'use client';

import {
  PARTNER_KIND_LABELS,
  PARTNER_KINDS,
  type CareUnitDto,
  type PartnerDto,
  type SupervisorDto,
} from '@educore/validation';
import { Building2, FileText, Plus, Trash2, UserRound } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDate } from './common';

const AGREEMENT: Record<
  PartnerDto['agreementStatus'],
  { label: string; tone: 'success' | 'danger' | 'neutral' }
> = {
  active: { label: 'Convention en cours', tone: 'success' },
  expired: { label: 'Convention expirée', tone: 'danger' },
  none: { label: 'Sans convention', tone: 'neutral' },
};

/** Partenaires d'accueil (hôpitaux, centres de santé, entreprises) ; fiche : encadreurs et services. */
export function PartnersPage() {
  const canManage = useCan('internships.company.manage');
  const [editing, setEditing] = useState<PartnerDto | 'new' | null>(null);
  const [selected, setSelected] = useState<PartnerDto | null>(null);
  const [reload, setReload] = useState(0);

  const columns: DataColumn<PartnerDto>[] = [
    {
      key: 'name',
      header: 'Partenaire',
      render: (p) => (
        <div>
          <p className="font-medium text-navy">{p.name}</p>
          <p className="text-xs text-muted">
            {PARTNER_KIND_LABELS[p.kind]}
            {p.city ? ` · ${p.city}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'agreement',
      header: 'Convention',
      render: (p) => (
        <div>
          <Badge tone={AGREEMENT[p.agreementStatus].tone}>
            {AGREEMENT[p.agreementStatus].label}
          </Badge>
          {p.agreementEnd && (
            <p className="mt-1 text-xs text-muted">jusqu’au {frDate(p.agreementEnd)}</p>
          )}
        </div>
      ),
    },
    { key: 'contact', header: 'Contact', render: (p) => p.contactName ?? p.contactPhone ?? '—' },
    { key: 'units', header: 'Services', render: (p) => p.careUnits },
    { key: 'supervisors', header: 'Encadreurs', render: (p) => p.supervisors },
    { key: 'internships', header: 'Stages', render: (p) => p.internships },
  ];

  return (
    <div className="space-y-6">
      <DataTable
        endpoint="/internships/partners"
        columns={columns}
        unit="partenaire(s)"
        reloadKey={reload}
        searchPlaceholder="Nom ou ville…"
        onRowClick={setSelected}
        actions={
          canManage ? (
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
              Ajouter un partenaire
            </Button>
          ) : undefined
        }
        empty={{
          icon: <Building2 className="size-6" />,
          title: 'Aucun partenaire',
          description:
            'Ajoutez les hôpitaux, centres de santé et entreprises qui accueillent vos stagiaires.',
        }}
      />
      {selected && (
        <PartnerCard
          key={selected.id + reload}
          partner={selected}
          canManage={canManage}
          onEdit={() => setEditing(selected)}
          onChanged={() => setReload((n) => n + 1)}
          onRemoved={() => {
            setSelected(null);
            setReload((n) => n + 1);
          }}
        />
      )}
      {editing && (
        <PartnerDialog
          partner={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            setEditing(null);
            setSelected(p);
            setReload((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}

function PartnerCard({
  partner,
  canManage,
  onEdit,
  onChanged,
  onRemoved,
}: {
  partner: PartnerDto;
  canManage: boolean;
  onEdit: () => void;
  onChanged: () => void;
  onRemoved: () => void;
}) {
  const toast = useToast();
  const withUnits = useCan('health.facility.manage');
  const supervisors = useApi<SupervisorDto[]>(
    `/internships/supervisors?organizationId=${partner.id}`,
  );
  const units = useApi<CareUnitDto[]>(
    withUnits ? `/clinical/units?organizationId=${partner.id}` : null,
  );
  const [addingSup, setAddingSup] = useState(false);
  const [addingUnit, setAddingUnit] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [linking, setLinking] = useState<SupervisorDto | null>(null);

  async function remove() {
    const r = await apiFetch(`/internships/partners/${partner.id}`, { method: 'DELETE' });
    if (!r.ok) return toast.error(r.error.message);
    toast.success('Partenaire retiré.');
    onRemoved();
  }
  async function removeUnit(id: string) {
    const r = await apiFetch(`/clinical/units/${id}`, { method: 'DELETE' });
    if (!r.ok) return toast.error(r.error.message);
    units.reload();
    onChanged();
  }

  return (
    <Card
      title={partner.name}
      description={[PARTNER_KIND_LABELS[partner.kind], partner.address, partner.city]
        .filter(Boolean)
        .join(' · ')}
      actions={
        <div className="flex flex-wrap gap-2">
          {partner.hasAgreementFile && (
            <a
              href={`/api/v1/internships/partners/${partner.id}/agreement`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-navy hover:bg-surface"
            >
              <FileText className="size-4" /> Convention
            </a>
          )}
          {canManage && (
            <>
              <Button size="sm" variant="secondary" onClick={onEdit}>
                Modifier
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 className="size-4" />}
                onClick={() => setRemoving(true)}
              >
                Retirer
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className={`grid gap-6 ${withUnits ? 'lg:grid-cols-2' : ''}`}>
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-navy">Encadreurs</h3>
            {canManage && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Plus className="size-4" />}
                onClick={() => setAddingSup(true)}
              >
                Ajouter
              </Button>
            )}
          </div>
          {supervisors.data?.length ? (
            <ul className="divide-y divide-line text-sm">
              {supervisors.data.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="flex items-center gap-2 text-navy">
                    <UserRound className="size-4 text-muted" /> {s.firstName} {s.lastName}
                    {s.title && <span className="text-muted">· {s.title}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge tone={s.hasAccount ? 'success' : 'neutral'}>
                      {s.hasAccount ? 'Espace encadreur' : 'Sans compte'}
                    </Badge>
                    {canManage && (
                      <button
                        type="button"
                        className="text-xs font-medium text-primary hover:underline"
                        onClick={() => setLinking(s)}
                      >
                        {s.hasAccount ? 'Changer' : 'Relier un compte'}
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Aucun encadreur.</p>
          )}
        </section>
        {withUnits && (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-navy">Services et capacités</h3>
              <Button
                size="sm"
                variant="secondary"
                icon={<Plus className="size-4" />}
                onClick={() => setAddingUnit(true)}
              >
                Ajouter
              </Button>
            </div>
            {units.data?.length ? (
              <ul className="divide-y divide-line text-sm">
                {units.data.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-navy">{u.name}</span>
                    <span className="flex items-center gap-3 text-muted">
                      <span>
                        <b className={u.occupancy >= u.capacity ? 'text-danger' : 'text-navy'}>
                          {u.occupancy}
                        </b>{' '}
                        / {u.capacity} aujourd’hui
                      </span>
                      <button
                        type="button"
                        aria-label={`Retirer ${u.name}`}
                        className="rounded p-1 hover:bg-danger/10 hover:text-danger"
                        onClick={() => void removeUnit(u.id)}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                Aucun service : ajoutez maternité, pédiatrie, urgences…
              </p>
            )}
          </section>
        )}
      </div>
      {addingSup && (
        <SupervisorDialog
          organizationId={partner.id}
          onClose={() => setAddingSup(false)}
          onSaved={() => {
            setAddingSup(false);
            supervisors.reload();
            onChanged();
          }}
        />
      )}
      {addingUnit && (
        <UnitDialog
          organizationId={partner.id}
          onClose={() => setAddingUnit(false)}
          onSaved={() => {
            setAddingUnit(false);
            units.reload();
            onChanged();
          }}
        />
      )}
      {linking && (
        <AccountDialog
          supervisor={linking}
          onClose={() => setLinking(null)}
          onSaved={() => {
            setLinking(null);
            supervisors.reload();
          }}
        />
      )}
      <ConfirmDialog
        open={removing}
        title="Retirer ce partenaire ?"
        message="Il n’apparaîtra plus dans les listes ; ses stages passés restent consultables."
        confirmLabel="Retirer"
        danger
        onConfirm={() => void remove()}
        onClose={() => setRemoving(false)}
      />
    </Card>
  );
}

function PartnerDialog({
  partner,
  onClose,
  onSaved,
}: {
  partner: PartnerDto | null;
  onClose: () => void;
  onSaved: (p: PartnerDto) => void;
}) {
  const [form, setForm] = useState({
    name: partner?.name ?? '',
    kind: partner?.kind ?? 'hospital',
    sector: partner?.sector ?? '',
    address: partner?.address ?? '',
    city: partner?.city ?? '',
    contactName: partner?.contactName ?? '',
    contactPhone: partner?.contactPhone ?? '',
    contactEmail: partner?.contactEmail ?? '',
    agreementStart: partner?.agreementStart ?? '',
    agreementEnd: partner?.agreementEnd ?? '',
    notes: partner?.notes ?? '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setBusy(true);
    const data = new FormData();
    for (const [k, v] of Object.entries(form)) data.set(k, v);
    if (file) data.set('agreement', file);
    const r = partner
      ? await apiForm<PartnerDto>(`/internships/partners/${partner.id}`, data, 'PUT')
      : await apiForm<PartnerDto>('/internships/partners', data);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved(r.data);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={partner ? 'Modifier le partenaire' : 'Nouveau partenaire'}
      wide
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Nom"
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          error={fieldError(error, 'name')}
        />
        <SelectField label="Type" value={form.kind} onChange={(e) => set('kind', e.target.value)}>
          {PARTNER_KINDS.map((k) => (
            <option key={k} value={k}>
              {PARTNER_KIND_LABELS[k]}
            </option>
          ))}
        </SelectField>
        <Field
          label="Adresse"
          value={form.address}
          onChange={(e) => set('address', e.target.value)}
        />
        <Field label="Ville" value={form.city} onChange={(e) => set('city', e.target.value)} />
        <Field
          label="Secteur d’activité"
          value={form.sector}
          onChange={(e) => set('sector', e.target.value)}
        />
        <Field
          label="Responsable"
          value={form.contactName}
          onChange={(e) => set('contactName', e.target.value)}
        />
        <Field
          label="Téléphone"
          value={form.contactPhone}
          onChange={(e) => set('contactPhone', e.target.value)}
        />
        <Field
          label="E-mail"
          type="email"
          value={form.contactEmail}
          onChange={(e) => set('contactEmail', e.target.value)}
          error={fieldError(error, 'contactEmail')}
        />
        <Field
          label="Convention : début"
          type="date"
          value={form.agreementStart}
          onChange={(e) => set('agreementStart', e.target.value)}
        />
        <Field
          label="Convention : fin"
          type="date"
          value={form.agreementEnd}
          onChange={(e) => set('agreementEnd', e.target.value)}
          error={fieldError(error, 'agreementEnd')}
        />
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-navy">
            Convention signée (PDF ou image, facultatif)
          </label>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            className="mt-1.5 block text-sm"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <div className="sm:col-span-2">
          <TextArea label="Notes" value={form.notes} onChange={(v) => set('notes', v)} rows={3} />
        </div>
      </div>
      {error && error.code !== 'VALIDATION_ERROR' && (
        <Alert tone="error" className="mt-4">
          {error.message}
        </Alert>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Annuler
        </Button>
        <Button loading={busy} onClick={() => void save()}>
          Enregistrer
        </Button>
      </div>
    </Dialog>
  );
}

function SupervisorDialog({
  organizationId,
  onClose,
  onSaved,
}: {
  organizationId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    title: '',
    email: '',
    phone: '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  async function save() {
    const r = await apiFetch('/internships/supervisors', { body: { organizationId, ...form } });
    if (!r.ok) return setError(r.error);
    onSaved();
  }
  return (
    <Dialog open onClose={onClose} title="Nouvel encadreur">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Prénom"
          value={form.firstName}
          onChange={(e) => setForm({ ...form, firstName: e.target.value })}
          error={fieldError(error, 'firstName')}
        />
        <Field
          label="Nom"
          value={form.lastName}
          onChange={(e) => setForm({ ...form, lastName: e.target.value })}
          error={fieldError(error, 'lastName')}
        />
        <Field
          label="Fonction"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Ex. Sage-femme major"
        />
        <Field
          label="Téléphone"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <div className="sm:col-span-2">
          <Field
            label="E-mail"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            hint="Pour lui ouvrir un espace encadreur (invitation depuis Utilisateurs, rôle Enseignant)."
            error={fieldError(error, 'email')}
          />
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Annuler
        </Button>
        <Button onClick={() => void save()}>Enregistrer</Button>
      </div>
    </Dialog>
  );
}

function UnitDialog({
  organizationId,
  onClose,
  onSaved,
}: {
  organizationId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({ name: '', capacity: '4', notes: '' });
  const [error, setError] = useState<ApiError | null>(null);
  async function save() {
    const r = await apiFetch('/clinical/units', {
      body: { organizationId, name: form.name, capacity: Number(form.capacity), notes: form.notes },
    });
    if (!r.ok) return setError(r.error);
    onSaved();
  }
  return (
    <Dialog open onClose={onClose} title="Nouveau service">
      <div className="space-y-4">
        <Field
          label="Service"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Ex. Maternité"
          error={fieldError(error, 'name')}
        />
        <Field
          label="Capacité d’accueil simultanée"
          type="number"
          min={1}
          max={200}
          value={form.capacity}
          onChange={(e) => setForm({ ...form, capacity: e.target.value })}
          hint="Nombre de stagiaires que le service peut accueillir en même temps."
          error={fieldError(error, 'capacity')}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={() => void save()}>Enregistrer</Button>
        </div>
      </div>
    </Dialog>
  );
}

/**
 * Espace encadreur : on relie la fiche de l'encadreur à son compte EDUCORE (invité au préalable depuis Utilisateurs
 * avec le rôle Enseignant). Il ne verra alors que ses stagiaires.
 */
function AccountDialog({
  supervisor,
  onClose,
  onSaved,
}: {
  supervisor: SupervisorDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [q, setQ] = useState(supervisor.email ?? supervisor.lastName);
  const users = useApi<{
    data: Array<{ id: string; firstName: string; lastName: string; email: string }>;
  }>(`/users?pageSize=10&q=${encodeURIComponent(q)}`);
  async function link(userId: string | null) {
    const r = await apiFetch(`/internships/supervisors/${supervisor.id}/account`, {
      method: 'PUT',
      body: { userId },
    });
    if (!r.ok) return toast.error(r.error.message);
    toast.success(userId ? 'Espace encadreur ouvert.' : 'Compte détaché.');
    onSaved();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Espace encadreur — ${supervisor.firstName} ${supervisor.lastName}`}
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Invitez d’abord l’encadreur depuis Utilisateurs (rôle Enseignant), puis reliez son compte
          : il ne verra que ses stagiaires.
        </p>
        <Field label="Rechercher le compte" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="max-h-64 divide-y divide-line overflow-y-auto text-sm">
          {users.data?.data.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                {u.firstName} {u.lastName} <span className="text-muted">· {u.email}</span>
              </span>
              <Button size="sm" onClick={() => void link(u.id)}>
                Relier
              </Button>
            </li>
          ))}
        </ul>
        {users.error && <p className="text-sm text-danger">{users.error.message}</p>}
        <div className="flex justify-between gap-2">
          {supervisor.hasAccount ? (
            <Button variant="ghost" onClick={() => void link(null)}>
              Détacher le compte
            </Button>
          ) : (
            <span />
          )}
          <Button variant="secondary" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function NoPartner() {
  return <EmptyState title="Choisissez un partenaire" icon={<Building2 className="size-6" />} />;
}
