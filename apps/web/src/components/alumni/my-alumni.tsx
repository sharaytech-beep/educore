'use client';

import {
  ALUMNI_SITUATIONS,
  ALUMNI_SITUATION_LABELS,
  type AlumniOfferDto,
  type MyAlumniDto,
  type PaginatedResult,
} from '@educore/validation';
import { BookUser, Briefcase, GraduationCap, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { SectionTabs } from '@/components/ui/section-tabs';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { LabeledSwitch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDate } from './common';
import { OfferCard } from './offers';

/** Onglets de l'espace anciens du portail étudiant. */
export function MyAlumniTabs() {
  return (
    <SectionTabs
      label="Espace anciens"
      tabs={[
        { href: '/etudiant/anciens', label: 'Mon profil', icon: UserRound },
        { href: '/etudiant/anciens/offres', label: 'Offres', icon: Briefcase },
        { href: '/etudiant/anciens/annuaire', label: 'Annuaire', icon: BookUser },
      ]}
    />
  );
}

/** Diplôme pas encore enregistré par la scolarité : message au lieu de l'erreur brute. */
function NotAlumni({ message }: { message: string }) {
  return (
    <EmptyState title="Diplôme pas encore enregistré" icon={<GraduationCap className="size-5" />}>
      {message}
    </EmptyState>
  );
}

type Form = {
  consent: boolean;
  situation: string;
  employer: string;
  jobTitle: string;
  sector: string;
  city: string;
  country: string;
  linkedinUrl: string;
  bio: string;
  directoryOptIn: boolean;
  offersOptIn: boolean;
};

function toForm(data: MyAlumniDto): Form {
  const p = data.profile;
  return {
    consent: !!p.consentedAt,
    situation: p.situation ?? '',
    employer: p.employer ?? '',
    jobTitle: p.jobTitle ?? '',
    sector: p.sector ?? '',
    city: p.city ?? '',
    country: p.country ?? '',
    linkedinUrl: p.linkedinUrl ?? '',
    bio: p.bio ?? '',
    directoryOptIn: p.directoryOptIn,
    offersOptIn: p.offersOptIn,
  };
}

function ProfileForm({ data, onSaved }: { data: MyAlumniDto; onSaved: (d: MyAlumniDto) => void }) {
  const toast = useToast();
  const [form, setForm] = useState<Form>(() => toForm(data));
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<ApiError | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const consented = !!data.profile.consentedAt;
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const fe = (path: string) => fieldError(error, path);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await apiFetch<MyAlumniDto>('/alumni/me/profile', { method: 'PUT', body: form });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast.success('Profil enregistré.');
    onSaved(res.data);
  }

  async function withdraw() {
    setWithdrawing(true);
    setWithdrawError(null);
    const res = await apiFetch<MyAlumniDto>('/alumni/me/profile', { method: 'DELETE' });
    setWithdrawing(false);
    if (!res.ok) {
      setWithdrawError(res.error);
      return;
    }
    setConfirmWithdraw(false);
    toast.success('Consentement retiré : vos informations ont été effacées.');
    setForm(toForm(res.data));
    onSaved(res.data);
  }

  const needsEmployer = form.situation === 'employed' || form.situation === 'self_employed';

  return (
    <Card
      title="Mon parcours après le diplôme"
      description={
        consented
          ? `Consentement donné le ${frDate(data.profile.consentedAt)}. Vous pouvez modifier ou effacer ces informations à tout moment.`
          : 'Facultatif. Ces informations aident l’établissement à suivre l’insertion de ses diplômés.'
      }
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        {error && !error.details?.length && <Alert tone="error">{error.message}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Situation actuelle"
            value={form.situation}
            onChange={(e) => set('situation', e.target.value)}
            error={fe('situation')}
            required
          >
            <option value="">Choisir…</option>
            {ALUMNI_SITUATIONS.map((s) => (
              <option key={s} value={s}>
                {ALUMNI_SITUATION_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <Field
            label={
              needsEmployer ? 'Employeur ou activité' : 'Employeur ou établissement (facultatif)'
            }
            value={form.employer}
            onChange={(e) => set('employer', e.target.value)}
            error={fe('employer')}
            maxLength={150}
          />
          <Field
            label="Poste (facultatif)"
            value={form.jobTitle}
            onChange={(e) => set('jobTitle', e.target.value)}
            error={fe('jobTitle')}
            maxLength={150}
          />
          <Field
            label="Secteur (facultatif)"
            value={form.sector}
            onChange={(e) => set('sector', e.target.value)}
            error={fe('sector')}
            maxLength={100}
          />
          <Field
            label="Ville (facultatif)"
            value={form.city}
            onChange={(e) => set('city', e.target.value)}
            error={fe('city')}
            maxLength={100}
          />
          <Field
            label="Pays (facultatif)"
            value={form.country}
            onChange={(e) => set('country', e.target.value)}
            error={fe('country')}
            maxLength={100}
          />
        </div>
        <Field
          label="Profil professionnel en ligne (facultatif)"
          hint="Adresse commençant par https://"
          value={form.linkedinUrl}
          onChange={(e) => set('linkedinUrl', e.target.value)}
          error={fe('linkedinUrl')}
          inputMode="url"
          maxLength={300}
        />
        <TextArea
          label="Quelques mots sur vous (facultatif)"
          value={form.bio}
          onChange={(v) => set('bio', v)}
          error={fe('bio')}
          rows={3}
        />
        <div className="space-y-3 rounded-lg bg-surface p-4">
          <LabeledSwitch
            checked={form.directoryOptIn}
            onChange={(v) => set('directoryOptIn', v)}
            label="Figurer dans l’annuaire des anciens (visible par les autres anciens qui y figurent et par l’établissement)"
          />
          <LabeledSwitch
            checked={form.offersOptIn}
            onChange={(v) => set('offersOptIn', v)}
            label="Recevoir les offres d’emploi et de stage par notification"
          />
        </div>
        <label className="flex items-start gap-3 text-sm text-navy">
          <input
            type="checkbox"
            checked={form.consent}
            onChange={(e) => set('consent', e.target.checked)}
            className="mt-0.5 size-4 rounded border-line accent-primary"
          />
          <span>
            J’accepte que l’établissement conserve ces informations pour le suivi de ses diplômés
            (loi n° 2008-12 sur la protection des données personnelles). Je peux les effacer à tout
            moment.
            {fe('consent') && <span className="mt-1 block text-danger">{fe('consent')}</span>}
          </span>
        </label>
        <div className="flex flex-wrap justify-between gap-3">
          {consented ? (
            <Button type="button" variant="ghost" onClick={() => setConfirmWithdraw(true)}>
              Retirer mon consentement
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirmWithdraw}
        title="Retirer votre consentement ?"
        message="Votre situation, votre poste et vos coordonnées professionnelles seront effacés, et vous quitterez l’annuaire. Votre diplôme reste enregistré."
        confirmLabel="Retirer et effacer"
        danger
        loading={withdrawing}
        error={withdrawError?.message ?? null}
        onConfirm={withdraw}
        onClose={() => setConfirmWithdraw(false)}
      />
    </Card>
  );
}

/** Espace anciens : ses diplômes et son profil d'insertion, déclaratif et volontaire. */
export function MyAlumni() {
  const { data, error, loading, reload, mutate } = useApi<MyAlumniDto>('/alumni/me');
  if (loading && !data) return <Loading />;
  if (error?.code === 'NOT_ALUMNI') return <NotAlumni message={error.message} />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  return (
    <div className="space-y-5">
      <Card title="Mes diplômes">
        <ul className="divide-y divide-line">
          {data.records.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
            >
              <span className="font-medium text-navy">{r.programName}</span>
              <span className="text-sm text-muted">
                Promotion {r.graduationYear}
                {r.mention ? ` · mention ${r.mention}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <ProfileForm key={data.profile.updatedAt ?? 'new'} data={data} onSaved={mutate} />
    </div>
  );
}

/** Offres publiées par l'établissement pour ses anciens. */
export function MyAlumniOffers() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<PaginatedResult<AlumniOfferDto>>(
    `/alumni/me/offers?page=${page}&pageSize=10`,
  );
  if (loading && !data) return <Loading />;
  if (error?.code === 'NOT_ALUMNI') return <NotAlumni message={error.message} />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data || data.data.length === 0) {
    return (
      <EmptyState title="Aucune offre en ce moment" icon={<Briefcase className="size-5" />}>
        Les offres d’emploi et de stage publiées par l’établissement apparaîtront ici.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {data.data.map((o) => (
          <OfferCard key={o.id} offer={o} />
        ))}
      </div>
      <Pagination meta={data.meta} onPage={setPage} unit="offre(s)" />
    </div>
  );
}
