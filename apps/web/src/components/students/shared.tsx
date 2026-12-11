'use client';

import {
  STUDENT_STATUS_LABELS,
  STUDENT_STATUS_TONES,
  type AcademicTreeDegree,
  type AcademicYearOption,
  type ClassDto,
  type PaginatedResult,
  type StudentStatus,
} from '@educore/validation';
import { FileUp, GraduationCap, Repeat } from 'lucide-react';
import { useEffect } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';
import { SelectField } from '@/components/ui/select';
import { useApi } from '@/lib/use-api';

export function StudentsTabs() {
  const canImport = useCan('students.import.run');
  const canEnroll = useCan('students.enrollment.create');
  return (
    <SectionTabs
      label="Sections des étudiants"
      tabs={[
        { href: '/etudiants', label: 'Étudiants', icon: GraduationCap },
        ...(canImport ? [{ href: '/etudiants/import', label: 'Import', icon: FileUp }] : []),
        ...(canEnroll
          ? [{ href: '/etudiants/reinscription', label: 'Réinscription en masse', icon: Repeat }]
          : []),
      ]}
    />
  );
}

export function StudentStatusBadge({ status }: { status: StudentStatus }) {
  return <Badge tone={STUDENT_STATUS_TONES[status]}>{STUDENT_STATUS_LABELS[status]}</Badge>;
}

export function frDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('fr-SN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Dakar',
  });
}

export const fullName = (s: { firstName: string; lastName: string }) =>
  `${s.lastName.toUpperCase()} ${s.firstName}`;

/** Années académiques (header) : choix proposé et année de travail. */
export function useYearOptions() {
  const { data } = useApi<{ selected: AcademicYearOption | null; years: AcademicYearOption[] }>(
    '/academic-years/options',
  );
  return { years: data?.years ?? [], selected: data?.selected ?? null };
}

/** Formations actives et leurs niveaux. */
export function usePrograms() {
  const { data } = useApi<AcademicTreeDegree[]>('/academics/tree');
  return (data ?? []).flatMap((d) =>
    d.programs.map((p) => ({ id: p.id, name: p.name, degreeName: d.name, levels: p.levels })),
  );
}

/** Classes d'une année (et, si choisis, d'une formation et d'un niveau). */
export function useClasses(academicYearId: string, programId?: string, levelId?: string) {
  const query = new URLSearchParams({ pageSize: '100' });
  if (academicYearId) query.set('academicYearId', academicYearId);
  if (programId) query.set('programId', programId);
  if (levelId) query.set('levelId', levelId);
  const { data } = useApi<PaginatedResult<ClassDto>>(
    academicYearId ? `/classes?${query.toString()}` : null,
  );
  return data?.data ?? [];
}

export interface PlacementValue {
  academicYearId: string;
  programId: string;
  levelId: string;
  classId: string;
}

export const emptyPlacement: PlacementValue = {
  academicYearId: '',
  programId: '',
  levelId: '',
  classId: '',
};

/** Choix année → formation → niveau → classe, avec l'année de travail par défaut. */
export function PlacementFields({
  value,
  onChange,
  errors = {},
}: {
  value: PlacementValue;
  onChange: (value: PlacementValue) => void;
  errors?: Partial<Record<keyof PlacementValue, string>>;
}) {
  const { years, selected } = useYearOptions();
  const programs = usePrograms();
  const classes = useClasses(value.academicYearId, value.programId, value.levelId);
  const program = programs.find((p) => p.id === value.programId);

  useEffect(() => {
    if (!value.academicYearId && selected) onChange({ ...value, academicYearId: selected.id });
  }, [selected, value, onChange]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="Année académique"
        value={value.academicYearId}
        error={errors.academicYearId}
        onChange={(e) => onChange({ ...value, academicYearId: e.target.value, classId: '' })}
      >
        <option value="">Choisir…</option>
        {years.map((y) => (
          <option key={y.id} value={y.id} disabled={y.status === 'closed'}>
            {y.name}
            {y.status === 'closed' ? ' (clôturée)' : ''}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Formation"
        value={value.programId}
        error={errors.programId}
        onChange={(e) =>
          onChange({ ...value, programId: e.target.value, levelId: '', classId: '' })
        }
      >
        <option value="">Choisir…</option>
        {programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.degreeName})
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Niveau"
        value={value.levelId}
        error={errors.levelId}
        disabled={!program}
        onChange={(e) => onChange({ ...value, levelId: e.target.value, classId: '' })}
      >
        <option value="">Choisir…</option>
        {program?.levels.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Classe"
        value={value.classId}
        error={errors.classId}
        disabled={!value.levelId}
        hint={
          value.levelId && classes.length === 0
            ? 'Aucune classe pour ce niveau cette année : créez-la dans la structure académique.'
            : undefined
        }
        onChange={(e) => onChange({ ...value, classId: e.target.value })}
      >
        <option value="">Choisir…</option>
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.capacity !== null ? ` · ${c.capacity} places` : ''}
            {c.campusName ? ` · ${c.campusName}` : ''}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
