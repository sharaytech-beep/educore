'use client';

import {
  ENROLLMENT_TYPES,
  ENROLLMENT_TYPE_LABELS,
  type DuplicateCandidate,
  type FinanceSettingsDto,
  type StudentDetail,
} from '@educore/validation';
import { ArrowLeft, ArrowRight, Check, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormStepper } from '@/components/ui/form-stepper';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { PlacementFields, emptyPlacement, frDate, type PlacementValue } from './shared';

/** Champs texte du dossier (formulaire contrôlé : chaînes vides = non renseigné). */
export const STUDENT_FIELDS = [
  'lastName',
  'firstName',
  'birthDate',
  'birthPlace',
  'sex',
  'nationality',
  'nationalId',
  'phone',
  'email',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'lastDiploma',
  'diplomaYear',
  'previousSchool',
  'category',
  'notes',
] as const;
export type StudentFieldKey = (typeof STUDENT_FIELDS)[number];
export type StudentValues = Record<StudentFieldKey, string>;

export const emptyStudent = Object.fromEntries(STUDENT_FIELDS.map((k) => [k, ''])) as StudentValues;

export function valuesFrom(s: StudentDetail): StudentValues {
  return Object.fromEntries(
    STUDENT_FIELDS.map((k) => [k, s[k] === null || s[k] === undefined ? '' : String(s[k])]),
  ) as StudentValues;
}

/** Corps envoyé à l'API : chaînes vides → null, année du diplôme en nombre. */
export function studentPayload(v: StudentValues) {
  return {
    ...v,
    birthDate: v.birthDate || null,
    sex: v.sex || null,
    diplomaYear: v.diplomaYear ? Number(v.diplomaYear) : null,
    category: v.category || null,
  };
}

export function IdentityFields({
  values,
  onChange,
  error,
  prefix = '',
}: {
  values: StudentValues;
  onChange: (values: StudentValues) => void;
  error: ApiError | null;
  /** Chemin des erreurs renvoyées par l'API (ex. « student. » à la création). */
  prefix?: string;
}) {
  const set = (k: StudentFieldKey) => (e: { target: { value: string } }) =>
    onChange({ ...values, [k]: e.target.value });
  const err = (k: StudentFieldKey) => fieldError(error, `${prefix}${k}`);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Nom"
        required
        value={values.lastName}
        onChange={set('lastName')}
        error={err('lastName')}
      />
      <Field
        label="Prénom(s)"
        required
        value={values.firstName}
        onChange={set('firstName')}
        error={err('firstName')}
      />
      <Field
        label="Date de naissance"
        type="date"
        value={values.birthDate}
        onChange={set('birthDate')}
        error={err('birthDate')}
      />
      <Field
        label="Lieu de naissance"
        value={values.birthPlace}
        onChange={set('birthPlace')}
        error={err('birthPlace')}
      />
      <SelectField label="Sexe" value={values.sex} onChange={set('sex')} error={err('sex')}>
        <option value="">Non renseigné</option>
        <option value="F">Féminin</option>
        <option value="M">Masculin</option>
      </SelectField>
      <Field
        label="Nationalité"
        value={values.nationality}
        onChange={set('nationality')}
        error={err('nationality')}
      />
      <Field
        label="N° de pièce d’identité"
        value={values.nationalId}
        onChange={set('nationalId')}
        error={err('nationalId')}
      />
      <Field
        label="Téléphone"
        type="tel"
        value={values.phone}
        onChange={set('phone')}
        error={err('phone')}
      />
      <Field
        label="E-mail"
        type="email"
        value={values.email}
        onChange={set('email')}
        error={err('email')}
      />
      <Field
        label="Adresse"
        value={values.address}
        onChange={set('address')}
        error={err('address')}
      />
      <Field
        label="Contact d’urgence"
        value={values.emergencyContactName}
        onChange={set('emergencyContactName')}
        error={err('emergencyContactName')}
      />
      <Field
        label="Téléphone d’urgence"
        type="tel"
        value={values.emergencyContactPhone}
        onChange={set('emergencyContactPhone')}
        error={err('emergencyContactPhone')}
      />
    </div>
  );
}

export function BackgroundFields({
  values,
  onChange,
  error,
  prefix = '',
}: {
  values: StudentValues;
  onChange: (values: StudentValues) => void;
  error: ApiError | null;
  prefix?: string;
}) {
  const set = (k: StudentFieldKey) => (e: { target: { value: string } }) =>
    onChange({ ...values, [k]: e.target.value });
  const err = (k: StudentFieldKey) => fieldError(error, `${prefix}${k}`);
  const canFinance = useCan('finance.invoice.read');
  const categories =
    useApi<FinanceSettingsDto>(canFinance ? '/finance/settings' : null).data?.studentCategories ??
    [];
  const options =
    values.category && !categories.includes(values.category)
      ? [...categories, values.category]
      : categories;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Dernier diplôme"
        value={values.lastDiploma}
        onChange={set('lastDiploma')}
        error={err('lastDiploma')}
        placeholder="Baccalauréat, BTS…"
      />
      <Field
        label="Année d’obtention"
        type="number"
        min={1950}
        max={2100}
        value={values.diplomaYear}
        onChange={set('diplomaYear')}
        error={err('diplomaYear')}
      />
      <Field
        label="Établissement précédent"
        value={values.previousSchool}
        onChange={set('previousSchool')}
        error={err('previousSchool')}
      />
      {options.length > 0 && (
        <SelectField
          label="Catégorie tarifaire"
          value={values.category}
          onChange={set('category')}
          error={err('category')}
          hint="Détermine la grille tarifaire appliquée à la facturation."
        >
          <option value="">Aucune (tarif général)</option>
          {options.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </SelectField>
      )}
      <Field
        label="Observations"
        value={values.notes}
        onChange={set('notes')}
        error={err('notes')}
      />
    </div>
  );
}

const STEPS = ['Identité', 'Parcours', 'Inscription'] as const;

/** Création d'un dossier en trois étapes ; les dossiers ressemblants sont montrés avant de confirmer. */
export function CreateStudent() {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<StudentValues>(emptyStudent);
  const [enroll, setEnroll] = useState(true);
  const [placement, setPlacement] = useState<PlacementValue>(emptyPlacement);
  const [type, setType] = useState<(typeof ENROLLMENT_TYPES)[number]>('first');
  const [error, setError] = useState<ApiError | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(confirmDuplicate: boolean) {
    setBusy(true);
    setError(null);
    const result = await apiFetch<StudentDetail>('/students', {
      body: {
        student: studentPayload(values),
        enrollment: enroll ? { ...placement, type } : undefined,
        confirmDuplicate,
      },
    });
    setBusy(false);
    if (!result.ok) {
      if (result.error.code === 'POSSIBLE_DUPLICATE') {
        const details = result.error.details as unknown as { duplicates: DuplicateCandidate[] };
        setDuplicates(details.duplicates);
        return;
      }
      setError(result.error);
      const paths = result.error.details?.map((d) => d.path) ?? [];
      if (paths.some((p) => p.startsWith('enrollment'))) setStep(2);
      else if (paths.some((p) => /lastDiploma|diplomaYear|previousSchool|category|notes/.test(p)))
        setStep(1);
      else if (paths.length > 0) setStep(0);
      return;
    }
    toast.success(`Dossier créé : matricule ${result.data.matricule}.`);
    router.push(`/etudiants/${result.data.id}`);
  }

  const canNext = step === 0 ? !!values.lastName.trim() && !!values.firstName.trim() : true;
  const placementReady = !enroll || Object.values(placement).every(Boolean);

  return (
    <Card>
      <FormStepper steps={STEPS} current={step} onSelect={setStep} />
      {error && !error.details?.length && (
        <Alert tone="error" className="mb-4">
          {error.message}
        </Alert>
      )}
      {duplicates && (
        <Alert tone="warning" className="mb-4">
          <p className="font-medium">Des dossiers ressemblants existent déjà :</p>
          <ul className="mt-2 space-y-1">
            {duplicates.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/etudiants/${d.id}`}
                  target="_blank"
                  className="font-medium text-primary hover:underline"
                >
                  {d.name} ({d.matricule})
                </Link>
                {d.birthDate && <span> · né(e) le {frDate(d.birthDate)}</span>}
                <span className="text-muted"> — {d.reasons.join(', ')}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setDuplicates(null)}>
              Revoir la saisie
            </Button>
            <Button
              size="sm"
              loading={busy}
              icon={<Users className="size-4" />}
              onClick={() => void submit(true)}
            >
              C’est un autre étudiant : créer le dossier
            </Button>
          </div>
        </Alert>
      )}

      {step === 0 && (
        <IdentityFields values={values} onChange={setValues} error={error} prefix="student." />
      )}
      {step === 1 && (
        <BackgroundFields values={values} onChange={setValues} error={error} prefix="student." />
      )}
      {step === 2 && (
        <div className="space-y-4">
          <CheckboxField
            label="Inscrire l’étudiant maintenant"
            checked={enroll}
            onChange={setEnroll}
          />
          {enroll ? (
            <>
              <PlacementFields value={placement} onChange={setPlacement} />
              <div className="max-w-xs">
                <SelectField
                  label="Type d’inscription"
                  value={type}
                  onChange={(e) => setType(e.target.value as typeof type)}
                >
                  {(['first', 're_enrollment', 'exceptional', 'transfer'] as const).map((t) => (
                    <option key={t} value={t}>
                      {ENROLLMENT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </SelectField>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              Le dossier sera « en attente » : vous pourrez l’inscrire plus tard depuis sa fiche.
            </p>
          )}
        </div>
      )}

      <div className="mt-6 flex justify-between gap-3 border-t border-line pt-4">
        <Button
          variant="secondary"
          icon={<ArrowLeft className="size-4" />}
          onClick={() => (step === 0 ? router.push('/etudiants') : setStep(step - 1))}
        >
          {step === 0 ? 'Annuler' : 'Précédent'}
        </Button>
        {step < STEPS.length - 1 ? (
          <Button disabled={!canNext} onClick={() => setStep(step + 1)}>
            Suivant <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button
            loading={busy}
            disabled={!placementReady}
            icon={<Check className="size-4" />}
            onClick={() => void submit(false)}
          >
            Créer le dossier
          </Button>
        )}
      </div>
    </Card>
  );
}
