'use client';

import type { PublicAdmissionsDto } from '@educore/validation';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { useT } from '../i18n/client';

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
  'mt-1.5 h-12 w-full rounded-xl border border-[#E4DEE9] bg-white px-4 text-[15px] text-[#21172B] outline-none placeholder:text-[#9A93A0] focus:border-[#710B83] focus:ring-4 focus:ring-[#F4EEFD]';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="mt-8">
      <legend className="flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[17px] font-extrabold text-[#4C075D]">
        <span className="h-[3px] w-6 rounded-full bg-[#36A900]" aria-hidden />
        {title}
      </legend>
      <div className="mt-4 grid gap-x-6 gap-y-5 rounded-[20px] border border-[#EEE9F1] bg-[#FBF8FE] p-5 sm:grid-cols-2 sm:p-6">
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
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-[13px] font-bold text-[#4C075D]">
        {label} <span className="text-[#DC2626]">*</span>
      </span>
      {children}
      {error && <span className="mt-1 block text-[13px] text-[#DC2626]">{error}</span>}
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
  const { t: tr } = useT();
  const a = tr.admission;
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
        label: `${p.name}${p.levelName ? ` — ${p.levelName}` : ''}`,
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
      <div className="mt-6 rounded-[20px] border border-[#CDEBB8] bg-[#EEF9E6] p-6 text-[15px] text-[#5F5866]">
        <p className="font-bold text-[#4C075D]">{a.sent}</p>
        <p className="mt-2">{done}</p>
        <p className="mt-2">
          Pensez à vérifier vos courriers indésirables. Déjà un mot de passe ?{' '}
          <Link href={portal} className="font-semibold text-[#710B83] underline">
            Accéder à mon espace candidat
          </Link>
        </p>
      </div>
    );
  }

  if (info.loading && !data) {
    return <p className="mt-6 text-[15px] text-[#69636E]">{a.loading}</p>;
  }
  if (info.error || !data) {
    return (
      <p className="mt-6 text-[15px] text-[#DC2626]">
        Le formulaire est momentanément indisponible. Réessayez dans quelques instants ou
        appelez-nous.
      </p>
    );
  }
  if (choices.length === 0) {
    return (
      <p className="mt-6 text-[15px] text-[#5F5866]">
        Les candidatures ne sont pas ouvertes pour le moment. Revenez bientôt ou contactez-nous pour
        connaître les dates de la prochaine rentrée.
      </p>
    );
  }

  return (
    <form onSubmit={(ev) => void submit(ev)} noValidate className="text-[#5F5866]">
      <p className="mt-2 text-[14px]">
        Vous avez déjà déposé une demande ?{' '}
        <Link href={portal} className="font-semibold text-[#710B83] underline">
          Suivre mon dossier
        </Link>
      </p>

      <Group title={a.personal}>
        <Input label={a.firstName} error={e('firstName')}>
          <input
            className={line}
            value={form.firstName}
            onChange={(ev) => set('firstName')(ev.target.value)}
            autoComplete="given-name"
          />
        </Input>
        <Input label={a.lastName} error={e('lastName')}>
          <input
            className={line}
            value={form.lastName}
            onChange={(ev) => set('lastName')(ev.target.value)}
            autoComplete="family-name"
          />
        </Input>
        <Input label={a.birthDate} error={e('birthDate')}>
          <input
            type="date"
            className={line}
            value={form.birthDate}
            onChange={(ev) => set('birthDate')(ev.target.value)}
          />
        </Input>
        <Input label={a.birthPlace} error={e('birthPlace')}>
          <input
            className={line}
            value={form.birthPlace}
            onChange={(ev) => set('birthPlace')(ev.target.value)}
          />
        </Input>
        <Input label={a.email} error={e('email')}>
          <input
            type="email"
            className={line}
            value={form.email}
            onChange={(ev) => set('email')(ev.target.value)}
            autoComplete="email"
          />
        </Input>
        <Input label={a.phone} error={e('phone')}>
          <input
            type="tel"
            className={line}
            placeholder="+221 77 000 00 00"
            value={form.phone}
            onChange={(ev) => set('phone')(ev.target.value)}
            autoComplete="tel"
          />
        </Input>
        <Input label={a.sex} error={e('sex')}>
          <select className={line} value={form.sex} onChange={(ev) => set('sex')(ev.target.value)}>
            <option value="">{a.sexPlaceholder}</option>
            <option value="F">{a.female}</option>
            <option value="M">{a.male}</option>
          </select>
        </Input>
        <Input label={a.country} error={e('nationality')}>
          <select
            className={line}
            value={form.nationality}
            onChange={(ev) => set('nationality')(ev.target.value)}
          >
            {COUNTRIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Input>
      </Group>

      <Group title={a.program}>
        <Input label={a.programField} error={e('programId') ?? e('campaignId')} wide>
          <select
            className={line}
            value={form.choice}
            onChange={(ev) => set('choice')(ev.target.value)}
          >
            <option value="">{a.programPlaceholder}</option>
            {choices.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Input>
      </Group>

      <Group title={a.studies}>
        <Input label={a.diploma} error={e('lastDiploma')} wide>
          <select
            className={line}
            value={form.lastDiploma}
            onChange={(ev) => set('lastDiploma')(ev.target.value)}
          >
            <option value="">{a.diplomaPlaceholder}</option>
            {DIPLOMAS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Input>
      </Group>

      {campuses.length > 1 && (
        <Group title={a.campus}>
          <Input label={a.campus} error={e('campusId')} wide>
            <select
              className={line}
              value={form.campusId}
              onChange={(ev) => set('campusId')(ev.target.value)}
            >
              <option value="">{a.campusPlaceholder}</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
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
        <p className="font-[family-name:var(--font-poppins)] text-[15px] font-extrabold text-[#4C075D]">
          Consentement <span className="text-[#DC2626]">*</span>
        </p>
        <label className="mt-2 flex cursor-pointer items-start gap-3 text-[14px]">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[#710B83]"
            checked={consent}
            onChange={(ev) => setConsent(ev.target.checked)}
          />
          <span>
            Oui, j’accepte la politique de confidentialité ainsi que les conditions générales afin
            de soumettre ma candidature.
          </span>
        </label>
        {e('consent') && <p className="mt-1 text-[13px] text-[#DC2626]">{e('consent')}</p>}
      </div>

      {error && (
        <p className="mt-6 rounded-2xl bg-[#fdecec] px-4 py-3 text-[14px] text-[#DC2626]">
          {Array.isArray(error.details) && error.details.length > 0 ? a.checkFields : error.message}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || !consent}
        className="mt-8 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#36A900] to-[#278500] px-8 py-3.5 font-[family-name:var(--font-poppins)] text-[15px] font-extrabold text-white shadow-[0_8px_18px_rgba(54,169,0,0.3)] transition hover:-translate-y-0.5 hover:from-[#710B83] hover:to-[#4C075D] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? a.sending : a.submit}
      </button>
    </form>
  );
}
