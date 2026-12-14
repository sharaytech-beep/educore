'use client';

import { useTr } from '../i18n/client';
import type { PublicAdmissionsDto } from '@educore/validation';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

const COUNTRIES = [
  'Sénégal',
  'Mali',
  'Guinée',
  'Gambie',
  'Mauritanie',
  'Côte d’Ivoire',
  'Burkina Faso',
  'Niger',
  'Bénin',
  'Togo',
  'Cameroun',
  'Gabon',
  'Congo',
  'République démocratique du Congo',
  'Tchad',
  'République centrafricaine',
  'Guinée-Bissau',
  'Cap-Vert',
  'Maroc',
  'Tunisie',
  'Algérie',
  'Comores',
  'Madagascar',
  'Djibouti',
  'France',
  'Autre',
];

const DIPLOMAS = [
  'Baccalauréat',
  'BFEM',
  'Brevet de technicien (BT)',
  'BTS / DTS',
  'Licence',
  'Master',
  'Diplôme d’État (infirmier, sage-femme…)',
  'Doctorat',
  'Autre',
];

const line =
  'w-full border-0 border-b border-[#c9c9c9] bg-transparent px-0 py-2 text-[15px] text-[#54595F] outline-none placeholder:text-[#9a9a9a] focus:border-[#670CD7]';

function Group({ title, children }: { title: string; children: ReactNode }) {
  const T = useTr();
  return (
    <fieldset className="mt-8">
      <legend className="text-[13px] font-bold text-[#670CD7]">{T(title)}</legend>
      <div className="mt-3 grid gap-x-8 gap-y-6 border-l-4 border-[#e7dcf8] py-4 pl-6 sm:grid-cols-2">
        {children}
      </div>
    </fieldset>
  );
}

function Input({
  label,
  error,
  wide,
  children,
}: {
  label: string;
  error?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const T = useTr();
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-[13px] font-semibold text-[#670CD7]">
        {T(label)} <span className="text-[#DC2626]">*</span>
      </span>
      {children}
      {error && <span className="mt-1 block text-[13px] text-[#DC2626]">{T(error)}</span>}
    </label>
  );
}

const EMPTY = {
  firstName: '',
  lastName: '',
  birthDate: '',
  birthPlace: '',
  email: '',
  phone: '',
  sex: '',
  nationality: 'Sénégal',
  choice: '',
  lastDiploma: '',
  campusId: '',
  website: '',
};

/**
 * Formulaire « Demande d'admission » du site, enregistré dans les admissions d'EDUCORE : le compte candidat est créé
 * avec l'e-mail (lien pour choisir le mot de passe), les pièces s'ajoutent ensuite depuis l'espace candidat.
 */
export function AdmissionForm({ slug }: { slug: string }) {
  const T = useTr();
  const info = useApi<PublicAdmissionsDto>(`/public/admissions/${slug}`);
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const set = (key: keyof typeof EMPTY) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const e = (f: string) => fieldError(error, f);

  const data = info.data;
  const choices =
    data?.campaigns.flatMap((c) =>
      c.programs.map((p) => ({
        value: `${c.id}|${p.id}`,
        label: `${T(p.name)}${p.levelName ? ` — ${T(p.levelName)}` : ''}`,
        campaign: c.title,
      })),
    ) ?? [];
  const campuses = data?.campuses ?? [];
  const portal = `/candidater/${slug}`;

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const [campaignId, programId] = form.choice.split('|');
    setBusy(true);
    setError(null);
    const result = await apiFetch<{ message: string }>(`/public/admissions/${slug}/quick-apply`, {
      method: 'POST',
      body: {
        campaignId: campaignId || undefined,
        programId: programId || undefined,
        campusId: form.campusId || (campuses.length === 1 ? campuses[0]!.id : null),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        birthDate: form.birthDate || undefined,
        birthPlace: form.birthPlace,
        email: form.email.trim(),
        phone: form.phone,
        sex: form.sex || undefined,
        nationality: form.nationality,
        lastDiploma: form.lastDiploma,
        consent,
        website: form.website || undefined,
      },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setDone(result.data.message);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (done) {
    return (
      <div className="mt-6 rounded-md border-l-4 border-[#0ABA00] bg-[#f1fbf0] p-6 text-[15px] text-[#54595F]">
        <p className="font-bold text-[#23014E]">{T('Merci, votre demande est envoyée.')}</p>
        <p className="mt-2">{T(done)}</p>
        <p className="mt-2">
          Pensez à vérifier vos courriers indésirables. Déjà un mot de passe ?{' '}
          <Link href={portal} className="font-semibold text-[#670CD7] underline">
            {T('Accéder à mon espace candidat')}
          </Link>
        </p>
      </div>
    );
  }

  if (info.loading && !data) {
    return <p className="mt-6 text-[15px] text-[#7a7a7a]">{T('Chargement du formulaire…')}</p>;
  }
  if (info.error || !data) {
    return (
      <p className="mt-6 text-[15px] text-[#DC2626]">
        {T(
          'Le formulaire est momentanément indisponible. Réessayez dans quelques instants ou appelez-nous.',
        )}
      </p>
    );
  }
  if (choices.length === 0) {
    return (
      <p className="mt-6 text-[15px] text-[#54595F]">
        {T(
          'Les candidatures ne sont pas ouvertes pour le moment. Revenez bientôt ou contactez-nous pour connaître les dates de la prochaine rentrée.',
        )}
      </p>
    );
  }

  return (
    <form onSubmit={(ev) => void submit(ev)} noValidate className="text-[#54595F]">
      <p className="mt-2 text-[14px]">
        {T('Vous avez déjà déposé une demande ?')}{' '}
        <Link href={portal} className="font-semibold text-[#670CD7] underline">
          {T('Suivre mon dossier')}
        </Link>
      </p>

      <Group title={T('Informations personnelles')}>
        <Input label={T('Prénom (s)')} error={e('firstName')}>
          <input
            className={line}
            value={form.firstName}
            onChange={(ev) => set('firstName')(ev.target.value)}
            autoComplete="given-name"
          />
        </Input>
        <Input label={T('Nom')} error={e('lastName')}>
          <input
            className={line}
            value={form.lastName}
            onChange={(ev) => set('lastName')(ev.target.value)}
            autoComplete="family-name"
          />
        </Input>
        <Input label={T('Date de naissance')} error={e('birthDate')}>
          <input
            type="date"
            className={line}
            value={form.birthDate}
            onChange={(ev) => set('birthDate')(ev.target.value)}
          />
        </Input>
        <Input label={T('Lieu de naissance')} error={e('birthPlace')}>
          <input
            className={line}
            value={form.birthPlace}
            onChange={(ev) => set('birthPlace')(ev.target.value)}
          />
        </Input>
        <Input label={T('Email')} error={e('email')}>
          <input
            type="email"
            className={line}
            value={form.email}
            onChange={(ev) => set('email')(ev.target.value)}
            autoComplete="email"
          />
        </Input>
        <Input label={T('Téléphone')} error={e('phone')}>
          <input
            type="tel"
            className={line}
            placeholder="+221 77 000 00 00"
            value={form.phone}
            onChange={(ev) => set('phone')(ev.target.value)}
            autoComplete="tel"
          />
        </Input>
        <Input label={T('Sexe')} error={e('sex')}>
          <select className={line} value={form.sex} onChange={(ev) => set('sex')(ev.target.value)}>
            <option value="">{T('Renseignez votre sexe')}</option>
            <option value="F">{T('Féminin')}</option>
            <option value="M">{T('Masculin')}</option>
          </select>
        </Input>
        <Input label={T('Pays')} error={e('nationality')}>
          <select
            className={line}
            value={form.nationality}
            onChange={(ev) => set('nationality')(ev.target.value)}
          >
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {T(c)}
              </option>
            ))}
          </select>
        </Input>
      </Group>

      <Group title={T('Formation demandée')}>
        <Input label={T('Filière choisie')} error={e('programId') ?? e('campaignId')} wide>
          <select
            className={line}
            value={form.choice}
            onChange={(ev) => set('choice')(ev.target.value)}
          >
            <option value="">{T('Sélectionner votre filière')}</option>
            {choices.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Input>
      </Group>

      <Group title={T("Niveau d'études")}>
        <Input label={T('Diplôme obtenu')} error={e('lastDiploma')} wide>
          <select
            className={line}
            value={form.lastDiploma}
            onChange={(ev) => set('lastDiploma')(ev.target.value)}
          >
            <option value="">{T('Sélectionner votre diplôme obtenu')}</option>
            {DIPLOMAS.map((d) => (
              <option key={d} value={d}>
                {T(d)}
              </option>
            ))}
          </select>
        </Input>
      </Group>

      {campuses.length > 1 && (
        <Group title={T('Campus')}>
          <Input label={T('Campus')} error={e('campusId')} wide>
            <select
              className={line}
              value={form.campusId}
              onChange={(ev) => set('campusId')(ev.target.value)}
            >
              <option value="">{T('Sélectionner votre campus')}</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {T(c.name)}
                </option>
              ))}
            </select>
          </Input>
        </Group>
      )}

      {/* Champ piège invisible : rempli par les robots seulement. */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
        value={form.website}
        onChange={(ev) => set('website')(ev.target.value)}
      />

      <div className="mt-8">
        <p className="text-[13px] font-bold text-[#670CD7]">
          {T('Consentement')} <span className="text-[#DC2626]">*</span>
        </p>
        <label className="mt-2 flex cursor-pointer items-start gap-3 text-[14px]">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[#670CD7]"
            checked={consent}
            onChange={(ev) => setConsent(ev.target.checked)}
          />
          <span>
            {T(
              'Oui, j’accepte la politique de confidentialité ainsi que les conditions générales afin de soumettre ma candidature.',
            )}
          </span>
        </label>
        {e('consent') && <p className="mt-1 text-[13px] text-[#DC2626]">{e('consent')}</p>}
      </div>

      {error && (
        <p className="mt-6 rounded-md bg-[#fdecec] px-4 py-3 text-[14px] text-[#DC2626]">
          {Array.isArray(error.details) && error.details.length > 0
            ? 'Vérifiez les champs signalés en rouge.'
            : error.message}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || !consent}
        className="mt-6 rounded-[3px] bg-[#670CD7] px-5 py-3 text-[14px] font-bold text-white transition hover:bg-[#23014E] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? 'Envoi en cours…' : 'Soumettre'}
      </button>
    </form>
  );
}
