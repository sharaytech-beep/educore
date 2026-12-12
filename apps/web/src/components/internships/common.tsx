'use client';

import {
  INTERNSHIP_STATUS_LABELS,
  type CareUnitDto,
  type InternshipDto,
  type InternshipInput,
  type InternshipStatus,
  type PaginatedResult,
  type PartnerDto,
  type SupervisorDto,
} from '@educore/validation';
import { useEffect, useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Date AAAA-MM-JJ affichée à la française : « 12/12/2026 ». */
export function frDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

const STATUS_TONES: Record<
  InternshipStatus,
  'neutral' | 'info' | 'success' | 'warning' | 'danger'
> = {
  planned: 'neutral',
  ongoing: 'info',
  completed: 'warning',
  validated: 'success',
  cancelled: 'danger',
};

export function StatusBadge({ status }: { status: InternshipStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{INTERNSHIP_STATUS_LABELS[status]}</Badge>;
}

/** Barre de progression du carnet (0 à 100). */
export function Progress({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-surface ${className}`} aria-hidden>
      <div
        className={`h-full rounded-full ${value >= 100 ? 'bg-success' : 'bg-primary'}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

type StudentOption = { id: string; matricule: string; firstName: string; lastName: string };

/**
 * Création ou modification d'un stage : étudiant (recherche), partenaire, service (extension santé), encadreur,
 * dates, objectifs. Le serveur contrôle la capacité du service et les références.
 */
export function InternshipDialog({
  open,
  internship,
  withUnits,
  onClose,
  onSaved,
}: {
  open: boolean;
  internship?: InternshipDto | null;
  withUnits: boolean;
  onClose: () => void;
  onSaved: (row: InternshipDto) => void;
}) {
  const [form, setForm] = useState({
    studentId: internship?.student.id ?? '',
    organizationId: internship?.organization.id ?? '',
    careUnitId: internship?.careUnit?.id ?? '',
    supervisorId: internship?.supervisor?.id ?? '',
    title: internship?.title ?? '',
    objectives: internship?.objectives ?? '',
    startDate: internship?.startDate ?? '',
    endDate: internship?.endDate ?? '',
  });
  const [q, setQ] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const partners = useApi<PaginatedResult<PartnerDto>>(
    open ? '/internships/partners?pageSize=100' : null,
  );
  const supervisors = useApi<SupervisorDto[]>(
    open && form.organizationId
      ? `/internships/supervisors?organizationId=${form.organizationId}`
      : null,
  );
  const units = useApi<CareUnitDto[]>(
    open && withUnits && form.organizationId
      ? `/clinical/units?organizationId=${form.organizationId}`
      : null,
  );
  const students = useApi<PaginatedResult<StudentOption>>(
    open && !internship ? `/students?pageSize=20${q ? `&q=${encodeURIComponent(q)}` : ''}` : null,
  );

  useEffect(() => {
    if (!open) setError(null);
  }, [open]);

  async function submit() {
    setBusy(true);
    setError(null);
    const body: InternshipInput = {
      studentId: form.studentId,
      organizationId: form.organizationId,
      careUnitId: form.careUnitId || null,
      supervisorId: form.supervisorId || null,
      tutorId: internship?.tutor?.id ?? null,
      title: form.title,
      objectives: form.objectives || null,
      startDate: form.startDate,
      endDate: form.endDate,
    };
    const result = internship
      ? await apiFetch<InternshipDto>(`/internships/${internship.id}`, { method: 'PUT', body })
      : await apiFetch<InternshipDto>('/internships', { body });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.data);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={internship ? 'Modifier le stage' : 'Nouveau stage'}
      wide
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {internship ? (
          <p className="text-sm sm:col-span-2">
            Étudiant :{' '}
            <b>
              {internship.student.lastName} {internship.student.firstName}
            </b>{' '}
            ({internship.student.matricule})
          </p>
        ) : (
          <div className="space-y-2 sm:col-span-2">
            <Field
              label="Rechercher l’étudiant"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nom, prénom ou matricule"
            />
            <SelectField
              label="Étudiant"
              value={form.studentId}
              onChange={(e) => set('studentId', e.target.value)}
              error={fieldError(error, 'studentId')}
            >
              <option value="">— Choisir —</option>
              {students.data?.data.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.lastName} {s.firstName} · {s.matricule}
                </option>
              ))}
            </SelectField>
          </div>
        )}
        <SelectField
          label="Lieu de stage"
          value={form.organizationId}
          onChange={(e) =>
            setForm((f) => ({
              ...f,
              organizationId: e.target.value,
              careUnitId: '',
              supervisorId: '',
            }))
          }
          error={fieldError(error, 'organizationId')}
        >
          <option value="">— Choisir —</option>
          {partners.data?.data.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
        {withUnits ? (
          <SelectField
            label="Service"
            value={form.careUnitId}
            onChange={(e) => set('careUnitId', e.target.value)}
            hint="Facultatif. La capacité du service est contrôlée."
          >
            <option value="">— Aucun —</option>
            {units.data?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.capacity} place{u.capacity > 1 ? 's' : ''})
              </option>
            ))}
          </SelectField>
        ) : (
          <div />
        )}
        <SelectField
          label="Encadreur"
          value={form.supervisorId}
          onChange={(e) => set('supervisorId', e.target.value)}
        >
          <option value="">— À désigner —</option>
          {supervisors.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.firstName} {s.lastName}
              {s.title ? ` · ${s.title}` : ''}
            </option>
          ))}
        </SelectField>
        <Field
          label="Intitulé"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          error={fieldError(error, 'title')}
          placeholder="Ex. Stage de maternité"
        />
        <Field
          label="Début"
          type="date"
          value={form.startDate}
          onChange={(e) => set('startDate', e.target.value)}
          error={fieldError(error, 'startDate')}
        />
        <Field
          label="Fin"
          type="date"
          value={form.endDate}
          onChange={(e) => set('endDate', e.target.value)}
          error={fieldError(error, 'endDate')}
        />
        <div className="sm:col-span-2">
          <TextArea
            label="Objectifs"
            value={form.objectives}
            onChange={(v) => set('objectives', v)}
            rows={3}
          />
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
        <Button loading={busy} onClick={() => void submit()}>
          Enregistrer
        </Button>
      </div>
    </Dialog>
  );
}
