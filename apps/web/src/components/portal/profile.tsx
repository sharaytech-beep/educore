'use client';

import {
  GUARDIAN_RELATIONSHIP_LABELS,
  type GuardianRights,
  type PortalSettingsDto,
  type SelfProfileDto,
} from '@educore/validation';
import { Lock, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LabeledSwitch } from '@/components/communication/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

type Editable = Pick<
  SelfProfileDto,
  'address' | 'phone' | 'email' | 'emergencyContactName' | 'emergencyContactPhone'
>;

const EMPTY: Record<keyof Editable, string> = {
  address: '',
  phone: '',
  email: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
};

const RIGHTS: { key: keyof GuardianRights; label: string }[] = [
  { key: 'results', label: 'Notes et résultats' },
  { key: 'attendance', label: 'Absences et retards' },
  { key: 'finance', label: 'Factures et paiements' },
];

/**
 * « Mon profil » de l'étudiant : identité en lecture seule, coordonnées modifiables (PRD §8 règle 13 : adresse,
 * téléphone, e-mail, personne à prévenir), et, pour l'étudiant majeur, ce que voit chacun de ses parents ou tuteurs.
 */
export function SelfProfile() {
  const toast = useToast();
  const { data, error, loading, reload, mutate } = useApi<SelfProfileDto>('/portal/profile');
  const [form, setForm] = useState(EMPTY);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const [rightBusy, setRightBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setForm({
      address: data.address ?? '',
      phone: data.phone ?? '',
      email: data.email ?? '',
      emergencyContactName: data.emergencyContactName ?? '',
      emergencyContactPhone: data.emergencyContactPhone ?? '',
    });
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const dirty = (Object.keys(EMPTY) as (keyof Editable)[]).some((k) => form[k] !== (data[k] ?? ''));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    const result = await apiFetch<SelfProfileDto>('/portal/profile', {
      method: 'PATCH',
      body: form,
    });
    setSaving(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    mutate(result.data);
    toast.success('Coordonnées enregistrées.');
  }

  async function setRight(linkId: string, key: keyof GuardianRights, value: boolean) {
    setRightBusy(`${linkId}:${key}`);
    const result = await apiFetch<SelfProfileDto>(`/portal/profile/guardians/${linkId}`, {
      method: 'PATCH',
      body: { [key]: value },
    });
    setRightBusy(null);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    mutate(result.data);
    toast.success('Accès mis à jour.');
  }

  const set = (key: keyof Editable) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="space-y-5">
      <Card
        title="Identité"
        description="Pour corriger ces informations, adressez-vous à la scolarité."
      >
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Nom</dt>
            <dd className="font-medium text-navy">
              {data.lastName.toUpperCase()} {data.firstName}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Matricule</dt>
            <dd className="font-medium tabular-nums text-navy">{data.matricule}</dd>
          </div>
          <div>
            <dt className="text-muted">Date de naissance</dt>
            <dd className="font-medium text-navy">
              <DateDisplay value={data.birthDate} />
            </dd>
          </div>
        </dl>
      </Card>

      <Card title="Mes coordonnées">
        <form className="space-y-4" onSubmit={(e) => void save(e)}>
          {saveError && !Array.isArray(saveError.details) && (
            <Alert tone="error">{saveError.message}</Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Téléphone"
              type="tel"
              value={form.phone}
              onChange={set('phone')}
              error={fieldError(saveError, 'phone')}
              maxLength={30}
            />
            <Field
              label="E-mail"
              type="email"
              value={form.email}
              onChange={set('email')}
              error={fieldError(saveError, 'email')}
            />
          </div>
          <Field
            label="Adresse"
            value={form.address}
            onChange={set('address')}
            error={fieldError(saveError, 'address')}
            maxLength={300}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Personne à prévenir"
              value={form.emergencyContactName}
              onChange={set('emergencyContactName')}
              error={fieldError(saveError, 'emergencyContactName')}
              maxLength={150}
            />
            <Field
              label="Téléphone de la personne à prévenir"
              type="tel"
              value={form.emergencyContactPhone}
              onChange={set('emergencyContactPhone')}
              error={fieldError(saveError, 'emergencyContactPhone')}
              maxLength={30}
            />
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              loading={saving}
              disabled={!dirty}
              icon={<Save className="size-4" />}
            >
              Enregistrer
            </Button>
          </div>
        </form>
      </Card>

      {data.guardians.length > 0 && (
        <Card
          title="Mes parents et tuteurs"
          description={
            data.canRestrictGuardians
              ? 'Vous êtes majeur(e) : choisissez ce que chacun peut consulter dans son espace parent.'
              : 'Ce que chacun peut consulter dans son espace parent.'
          }
        >
          {!data.canRestrictGuardians && (
            <p className="mb-3 flex items-center gap-2 text-sm text-muted">
              <Lock className="size-4" aria-hidden />
              Ces accès sont réglés par la scolarité.
            </p>
          )}
          <ul className="divide-y divide-line">
            {data.guardians.map((g) => (
              <li key={g.linkId} className="py-3">
                <p className="font-medium text-navy">
                  {g.firstName} {g.lastName}{' '}
                  <span className="text-sm font-normal text-muted">
                    · {GUARDIAN_RELATIONSHIP_LABELS[g.relationship]}
                  </span>
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {RIGHTS.map((r) => (
                    <LabeledSwitch
                      key={r.key}
                      label={r.label}
                      checked={g.rights[r.key]}
                      disabled={!data.canRestrictGuardians || rightBusy !== null}
                      onChange={(v) => void setRight(g.linkId, r.key, v)}
                    />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** Réglages des portails (back-office, paramètres de l'établissement). */
export function PortalSettingsForm() {
  const toast = useToast();
  const canEdit = useCan('institution.settings.update');
  const { data, error, loading, reload, mutate } = useApi<PortalSettingsDto>('/portal/settings');
  const [form, setForm] = useState<{ adultPrivacy: boolean; majorityAge: string } | null>(null);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setForm({ adultPrivacy: data.adultPrivacy, majorityAge: String(data.majorityAge) });
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data || !form) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setSaveError(null);
    const result = await apiFetch<PortalSettingsDto>('/portal/settings', {
      method: 'PUT',
      body: { adultPrivacy: form.adultPrivacy, majorityAge: form.majorityAge },
    });
    setSaving(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    mutate(result.data);
    toast.success('Réglages des portails enregistrés.');
  }

  return (
    <Card
      title="Portail parent : confidentialité de l’étudiant majeur"
      description="L’étudiant qui a atteint l’âge de la majorité peut choisir ce que ses parents ou tuteurs consultent (notes, absences, finances)."
    >
      <form className="space-y-4" onSubmit={(e) => void save(e)}>
        {saveError && !Array.isArray(saveError.details) && (
          <Alert tone="error">{saveError.message}</Alert>
        )}
        <LabeledSwitch
          label="Autoriser l’étudiant majeur à restreindre l’accès de ses tuteurs"
          checked={form.adultPrivacy}
          disabled={!canEdit}
          onChange={(v) => setForm({ ...form, adultPrivacy: v })}
        />
        <div className="max-w-48">
          <Field
            label="Âge de la majorité"
            type="number"
            min={15}
            max={25}
            value={form.majorityAge}
            disabled={!canEdit || !form.adultPrivacy}
            onChange={(e) => setForm({ ...form, majorityAge: e.target.value })}
            error={fieldError(saveError, 'majorityAge')}
          />
        </div>
        {canEdit && (
          <div className="flex justify-end">
            <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
              Enregistrer
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}
