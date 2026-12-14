'use client';

import type { InstitutionSettings } from '@educore/validation';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ColorField } from '@/components/ui/color-field';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FormStepper } from '@/components/ui/form-stepper';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiUpload, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

type Key = Exclude<
  keyof InstitutionSettings,
  'id' | 'slug' | 'logoUrl' | 'emblemUrl' | 'cardFrontUrl' | 'cardBackUrl' | 'updatedAt'
>;

const STEPS: Array<{ title: string; fields: Key[] }> = [
  { title: 'Identité', fields: ['name', 'officialName', 'acronym'] },
  { title: 'Charte graphique', fields: ['brandPrimaryColor', 'brandAccentColor'] },
  { title: 'Coordonnées', fields: ['addressLine', 'city', 'country', 'phone', 'email', 'website'] },
  { title: 'Informations légales', fields: ['legalStatus', 'ninea', 'rccm', 'approvalRef'] },
  { title: 'Préférences', fields: ['currency', 'timezone', 'locale'] },
];

const LABELS: Record<Key, { label: string; hint?: string; required?: boolean }> = {
  name: { label: 'Nom usuel', required: true },
  officialName: {
    label: 'Nom officiel',
    hint: 'Tel qu’il apparaîtra sur les documents officiels.',
  },
  acronym: { label: 'Sigle' },
  brandPrimaryColor: {
    label: 'Couleur principale',
    hint: 'Boutons, liens, onglets ; la barre latérale en prend une teinte foncée. Vide : couleurs EDUCORE.',
  },
  brandAccentColor: {
    label: 'Couleur d’accent',
    hint: 'Touches secondaires (repère du menu, liserés). Vide : la couleur principale.',
  },
  addressLine: { label: 'Adresse' },
  city: { label: 'Ville' },
  country: { label: 'Pays (code sur 2 lettres)', hint: 'SN pour le Sénégal, CI, ML, BF…' },
  phone: { label: 'Téléphone' },
  email: { label: 'E-mail de contact' },
  website: { label: 'Site web' },
  legalStatus: { label: 'Statut juridique', hint: 'Établissement privé, public, association…' },
  ninea: { label: 'NINEA' },
  rccm: { label: 'RCCM' },
  approvalRef: { label: 'Référence de l’autorisation d’ouverture' },
  currency: { label: 'Devise', hint: 'XOF : franc CFA, sans décimales.' },
  timezone: { label: 'Fuseau horaire' },
  locale: { label: 'Langue de l’interface' },
};

const TIMEZONES = [
  'Africa/Dakar',
  'Africa/Abidjan',
  'Africa/Bamako',
  'Africa/Ouagadougou',
  'Africa/Conakry',
  'Africa/Lome',
  'Africa/Niamey',
  'Africa/Porto-Novo',
  'Africa/Douala',
  'Africa/Libreville',
  'Africa/Kinshasa',
  'Africa/Casablanca',
  'Africa/Tunis',
  'Europe/Paris',
];

type Form = Record<Key, string>;

function toForm(s: InstitutionSettings): Form {
  const form = {} as Form;
  for (const step of STEPS) for (const key of step.fields) form[key] = s[key] ?? '';
  return form;
}

/**
 * Paramètres de l'établissement, en étapes. Chaque étape est enregistrée séparément ;
 * sans la permission institution.settings.update, l'écran est en lecture seule.
 */
export function SettingsForm() {
  const router = useRouter();
  const canEdit = useCan('institution.settings.update');
  const { data, error, loading, reload } = useApi<InstitutionSettings>('/institution');
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (data) setForm(toForm(data));
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data || !form) return null;

  const current = STEPS[step] ?? STEPS[0]!;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setSaveError(null);
    const body = Object.fromEntries(current.fields.map((k) => [k, form[k]]));
    const result = await apiFetch<InstitutionSettings>('/institution', { method: 'PATCH', body });
    setSaving(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    setForm(toForm(result.data));
    toast.success(`Étape « ${current.title} » enregistrée.`);
    router.refresh();
    if (step < STEPS.length - 1) setStep(step + 1);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
      <Card>
        <FormStepper
          steps={STEPS.map((s) => s.title)}
          current={step}
          free
          onSelect={(i) => {
            setStep(i);
            setSaveError(null);
          }}
        />

        <form onSubmit={save} className="space-y-4" noValidate>
          <fieldset disabled={!canEdit || saving} className="grid gap-4 sm:grid-cols-2">
            {current.fields.map((key) => {
              const meta = LABELS[key];
              const common = {
                label: meta.label + (meta.required ? ' *' : ''),
                hint: meta.hint,
                error: fieldError(saveError, key),
                value: form[key],
              };
              const set = (value: string) => setForm({ ...form, [key]: value });
              if (key === 'brandPrimaryColor' || key === 'brandAccentColor') {
                return (
                  <ColorField
                    key={key}
                    {...common}
                    placeholder={
                      key === 'brandPrimaryColor' ? '#670CD7' : form.brandPrimaryColor || '#670CD7'
                    }
                    disabled={!canEdit || saving}
                    onChange={set}
                  />
                );
              }
              if (key === 'timezone') {
                return (
                  <SelectField key={key} {...common} onChange={(e) => set(e.target.value)}>
                    {!TIMEZONES.includes(form.timezone) && (
                      <option value={form.timezone}>{form.timezone}</option>
                    )}
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </SelectField>
                );
              }
              if (key === 'locale') {
                return (
                  <SelectField key={key} {...common} onChange={(e) => set(e.target.value)}>
                    <option value="fr">Français</option>
                    <option value="en">Anglais</option>
                  </SelectField>
                );
              }
              return (
                <Field
                  key={key}
                  {...common}
                  type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'}
                  maxLength={key === 'country' ? 2 : key === 'currency' ? 3 : undefined}
                  onChange={(e) => set(e.target.value)}
                />
              );
            })}
          </fieldset>

          {saveError && !saveError.details && <Alert tone="error">{saveError.message}</Alert>}
          {saveError?.details && <Alert tone="error">Corrigez les champs signalés.</Alert>}

          <div className="flex justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={step === 0}
              onClick={() => setStep(step - 1)}
            >
              Étape précédente
            </Button>
            {canEdit ? (
              <Button type="submit" loading={saving}>
                {step < STEPS.length - 1 ? 'Enregistrer et continuer' : 'Enregistrer'}
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                disabled={step === STEPS.length - 1}
                onClick={() => setStep(step + 1)}
              >
                Étape suivante
              </Button>
            )}
          </div>
        </form>
      </Card>

      <div className="space-y-5 self-start">
        <ImageCard kind="logo" settings={data} canEdit={canEdit} onChange={reload} />
        <ImageCard kind="emblem" settings={data} canEdit={canEdit} onChange={reload} />
        <ImageCard kind="cardFront" settings={data} canEdit={canEdit} onChange={reload} />
        <ImageCard kind="cardBack" settings={data} canEdit={canEdit} onChange={reload} />
      </div>
    </div>
  );
}

const IMAGES = {
  logo: {
    path: 'logo',
    url: 'logoUrl',
    title: 'Logo',
    hint: 'Format libre, affiché en haut de la barre latérale et sur les documents.',
    empty: 'Aucun logo',
    upload: 'Déposer un logo',
    removeTitle: 'Retirer le logo',
    removeMessage: 'Le logo ne sera plus affiché dans l’application ni sur les nouveaux documents.',
  },
  emblem: {
    path: 'emblem',
    url: 'emblemUrl',
    title: 'Emblème',
    hint: 'Version carrée du logo (le symbole seul), utilisée comme icône de l’application.',
    empty: 'Aucun emblème : icône EDUCORE',
    upload: 'Déposer un emblème',
    removeTitle: 'Retirer l’emblème',
    removeMessage: 'L’icône EDUCORE reprendra sa place dans la barre latérale.',
  },
  cardFront: {
    path: 'card-front',
    url: 'cardFrontUrl',
    title: 'Fond de carte (recto)',
    hint: 'Recto vierge de votre carte d’étudiant, au format A6 portrait (105 × 148 mm, 1240 × 1748 pixels conseillés) : EDUCORE y écrit la photo et les informations de l’étudiant.',
    empty: 'Aucun fond : carte dessinée par EDUCORE',
    upload: 'Déposer le recto',
    removeTitle: 'Retirer le fond du recto',
    removeMessage:
      'Les nouvelles cartes seront dessinées par EDUCORE. Les cartes déjà émises ne changent pas.',
  },
  cardBack: {
    path: 'card-back',
    url: 'cardBackUrl',
    title: 'Fond de carte (verso)',
    hint: 'Verso de votre carte d’étudiant, au format A6 portrait : imprimé tel quel (par exemple la grille des paiements à tamponner).',
    empty: 'Aucun fond : verso dessiné par EDUCORE',
    upload: 'Déposer le verso',
    removeTitle: 'Retirer le fond du verso',
    removeMessage:
      'Les nouvelles cartes auront le verso dessiné par EDUCORE. Les cartes déjà émises ne changent pas.',
  },
} as const;

/** Dépôt du logo, de l'emblème ou d'un fond de carte, vérifiés et servis par l'API. */
function ImageCard({
  kind,
  settings,
  canEdit,
  onChange,
}: {
  kind: keyof typeof IMAGES;
  settings: InstitutionSettings;
  canEdit: boolean;
  onChange: () => void;
}) {
  const text = IMAGES[kind];
  const url = settings[text.url];
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const result = await apiUpload(`/institution/${text.path}`, file);
    setBusy(false);
    if (input.current) input.current.value = '';
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    toast.success(`${text.title} enregistré.`);
    onChange();
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const result = await apiFetch(`/institution/${text.path}`, { method: 'DELETE' });
    setBusy(false);
    setConfirm(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    toast.success(`${text.title} retiré.`);
    onChange();
    router.refresh();
  }

  return (
    <Card className="space-y-3">
      <h2 className="font-semibold text-navy">{text.title}</h2>
      <div className="flex h-36 items-center justify-center rounded-md bg-surface">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- fichier servi par l'API après contrôle d'accès
          <img
            src={url}
            alt={`${text.title} de ${settings.name}`}
            className={cn(
              'object-contain',
              kind === 'emblem'
                ? 'size-24 rounded-xl bg-white p-1 shadow-sm'
                : kind === 'logo'
                  ? 'max-h-32 max-w-full'
                  : 'max-h-32 rounded-sm shadow-sm',
            )}
          />
        ) : (
          <span className="px-3 text-center text-sm text-muted">{text.empty}</span>
        )}
      </div>
      <p className="text-xs text-muted">{text.hint} PNG, JPEG ou WebP, 2 Mo au maximum.</p>
      {error && <Alert tone="error">{error}</Alert>}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="secondary"
            loading={busy}
            onClick={() => input.current?.click()}
          >
            {url ? 'Remplacer' : text.upload}
          </Button>
          {url && (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>
              Retirer
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={text.removeTitle}
        message={text.removeMessage}
        confirmLabel="Retirer"
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onClose={() => setConfirm(false)}
      />
    </Card>
  );
}
