'use client';

import {
  PROGRAM_FORMATS,
  PROGRAM_FORMAT_PRESETS,
  suggestProgramCode,
  type AcademicYearOption,
  type LevelDto,
  type ProgramDto,
  type ProgramFormat,
} from '@educore/validation';
import { useState, type FormEvent } from 'react';
import { useCampusOptions } from '@/components/institution/campuses';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

function FormButtons({
  busy,
  onCancel,
  label,
}: {
  busy: boolean;
  onCancel: () => void;
  label: string;
}) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="secondary" onClick={onCancel}>
        Annuler
      </Button>
      <Button type="submit" loading={busy}>
        {label}
      </Button>
    </div>
  );
}

function CampusField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const campuses = useCampusOptions();
  if (campuses.length === 0) return null;
  return (
    <SelectField label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Non précisé</option>
      {campuses.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </SelectField>
  );
}

/** Types de formation, avec la durée et le nombre de bulletins de chacun. */
function FormatChoice({
  value,
  onChange,
}: {
  value: ProgramFormat | null;
  onChange: (format: ProgramFormat) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-navy">Type de formation *</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {PROGRAM_FORMATS.map((f) => (
          <label
            key={f}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm',
              value === f ? 'border-primary bg-primary-light' : 'border-line hover:border-primary',
            )}
          >
            <input
              type="radio"
              name="format"
              checked={value === f}
              onChange={() => onChange(f)}
              className="mt-0.5 accent-[#670CD7]"
            />
            <span>
              <span className="block font-semibold text-navy">
                {PROGRAM_FORMAT_PRESETS[f].label}
              </span>
              <span className="text-muted">{PROGRAM_FORMAT_PRESETS[f].summary}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Change le type d'une filière existante : le nombre de bulletins suit. */
export function ProgramFormatForm({
  program,
  current,
  onSaved,
  onCancel,
}: {
  program: ProgramDto;
  /** Type actuel, s'il correspond à l'un des types proposés. */
  current: ProgramFormat | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [format, setFormat] = useState<ProgramFormat | null>(current);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!format || format === current) return onCancel();
    setBusy(true);
    setError(null);
    const res = await apiFetch(`/programs/${program.id}/format`, {
      method: 'POST',
      body: { format },
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast.success(`« ${program.name} » : ${PROGRAM_FORMAT_PRESETS[format].summary}.`);
    onSaved();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-5" noValidate>
      {error && <Alert tone="error">{error.message}</Alert>}
      <FormatChoice value={format} onChange={setFormat} />
      <p className="text-sm text-muted">
        Les niveaux et le nombre de bulletins changent tout de suite. Les classes vides d’un niveau
        qui disparaît sont retirées. Si un niveau qui disparaît a déjà des étudiants, des
        candidatures ou des frais, le changement est refusé et rien n’est perdu.
      </p>
      <FormButtons busy={busy} onCancel={onCancel} label="Changer le type" />
    </form>
  );
}

/** Nom, type de formation, nombre de classes : le reste (diplôme, niveaux, bulletins) suit le type choisi. */
export function QuickProgramForm({
  year,
  onSaved,
  onCancel,
}: {
  /** Année des classes créées ; absente : filière et niveaux seulement. */
  year: AcademicYearOption | undefined;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [format, setFormat] = useState<ProgramFormat>('licence');
  const [classesPerLevel, setClassesPerLevel] = useState('1');
  const [campusId, setCampusId] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const shownCode = code ?? suggestProgramCode(name);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await apiFetch<{ id: string; classes: number }>('/programs/setup', {
      method: 'POST',
      body: {
        name,
        code: shownCode,
        format,
        academicYearId: year?.id ?? null,
        classesPerLevel: year ? Number(classesPerLevel) : 0,
        campusId: campusId || null,
      },
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast.success(`Filière « ${name} » créée avec ${res.data.classes} classe(s).`);
    onSaved();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-5" noValidate>
      {error && <Alert tone="error">{error.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Field
            label="Nom de la filière *"
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            error={fieldError(error, 'name')}
            placeholder="Licence en Biologie Médicale"
          />
        </div>
        <Field
          label="Code *"
          value={shownCode}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          error={fieldError(error, 'code')}
        />
      </div>
      <FormatChoice value={format} onChange={setFormat} />
      {year && (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={`Classes par niveau en ${year.name}`}
            value={classesPerLevel}
            onChange={(e) => setClassesPerLevel(e.target.value)}
          >
            <option value="0">Aucune pour l’instant</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </SelectField>
          <CampusField label="Campus des classes" value={campusId} onChange={setCampusId} />
        </div>
      )}
      <FormButtons busy={busy} onCancel={onCancel} label="Créer la filière" />
    </form>
  );
}

/** Classe d'un niveau, avec un nom et un code déjà proposés. */
export function QuickClassForm({
  program,
  level,
  year,
  index,
  onSaved,
  onCancel,
}: {
  program: ProgramDto;
  level: LevelDto;
  year: AcademicYearOption;
  /** Nombre de classes déjà présentes à ce niveau : propose le groupe suivant. */
  index: number;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const group = index > 0 && index < 26 ? String.fromCharCode(65 + index) : '';
  const [name, setName] = useState(
    `${program.code} ${level.name}${group ? ` — groupe ${group}` : ''}`,
  );
  const [code, setCode] = useState(
    `${program.code}-${level.code}${group ? `-${group}` : ''}`.slice(0, 20),
  );
  const [capacity, setCapacity] = useState('');
  const [campusId, setCampusId] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await apiFetch('/classes', {
      method: 'POST',
      body: {
        academicYearId: year.id,
        programId: program.id,
        levelId: level.id,
        name,
        code,
        campusId: campusId || null,
        capacity: capacity === '' ? null : Number(capacity),
      },
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast.success(`Classe « ${name} » créée.`);
    onSaved();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
      {error && <Alert tone="error">{error.message}</Alert>}
      <Field
        label="Nom de la classe *"
        value={name}
        autoFocus
        onChange={(e) => setName(e.target.value)}
        error={fieldError(error, 'name')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Code *"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          error={fieldError(error, 'code')}
          hint="Sert dans l’import Excel des étudiants."
        />
        <Field
          label="Places"
          type="number"
          min={1}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          error={fieldError(error, 'capacity')}
          hint="Vide : sans limite."
        />
      </div>
      <CampusField label="Campus" value={campusId} onChange={setCampusId} />
      <FormButtons busy={busy} onCancel={onCancel} label="Créer la classe" />
    </form>
  );
}
