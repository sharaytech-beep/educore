'use client';

import {
  EMPLOYEE_STATUS_LABELS,
  LEAVE_STATUS_LABELS,
  type EmployeeDetailDto,
  type EmployeeInput,
  type EmployeeStatusKey,
  type HrOptionsDto,
  type HrPositionDto,
  type LeaveStatusKey,
} from '@educore/validation';
import { Banknote, CalendarOff, Settings2, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SectionTabs } from '@/components/ui/section-tabs';
import { SelectField } from '@/components/ui/select';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Date AAAA-MM-JJ affichée à la française : « 12/12/2026 ». */
export function frDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

const EMPLOYEE_TONES: Record<EmployeeStatusKey, 'success' | 'warning' | 'neutral'> = {
  active: 'success',
  suspended: 'warning',
  left: 'neutral',
};

export function EmployeeStatusBadge({ status }: { status: EmployeeStatusKey }) {
  return <Badge tone={EMPLOYEE_TONES[status]}>{EMPLOYEE_STATUS_LABELS[status]}</Badge>;
}

const LEAVE_TONES: Record<LeaveStatusKey, 'warning' | 'success' | 'danger' | 'neutral'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export function LeaveStatusBadge({ status }: { status: LeaveStatusKey }) {
  return <Badge tone={LEAVE_TONES[status]}>{LEAVE_STATUS_LABELS[status]}</Badge>;
}

/** Onglets de la section RH, selon les droits. */
export function HrTabs() {
  const read = useCan('hr.employee.read');
  const approve = useCan('hr.leave.approve');
  const payroll = useCan('hr.payroll.manage');
  const manage = useCan('hr.employee.manage');
  const tabs = [
    ...(read ? [{ href: '/rh', label: 'Personnel', icon: Users }] : []),
    ...(approve ? [{ href: '/rh/conges', label: 'Congés', icon: CalendarOff }] : []),
    ...(payroll ? [{ href: '/rh/remunerations', label: 'Rémunérations', icon: Banknote }] : []),
    ...(manage ? [{ href: '/rh/reglages', label: 'Réglages', icon: Settings2 }] : []),
  ];
  return tabs.length > 1 ? <SectionTabs tabs={tabs} label="Ressources humaines" /> : null;
}

/** Affiche un fichier protégé de l'API dans un nouvel onglet. */
export function FileLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={`/api/v1${href}`}
      target="_blank"
      rel="noopener noreferrer"
      className="text-sm font-medium text-primary hover:underline"
    >
      {children}
    </a>
  );
}

type EmployeeForm = Record<
  | 'firstName'
  | 'lastName'
  | 'gender'
  | 'birthDate'
  | 'email'
  | 'phone'
  | 'address'
  | 'nationalId'
  | 'hireDate'
  | 'positionId'
  | 'departmentId'
  | 'userId'
  | 'teacherId'
  | 'emergencyContact'
  | 'notes',
  string
>;

const blank = (v: string) => (v.trim() === '' ? null : v.trim());

/**
 * Création ou modification d'une fiche employé, en deux étapes : identité et coordonnées, puis poste et liens
 * (compte EDUCORE pour les congés en libre-service, fiche enseignant). Le matricule est attribué par le serveur.
 */
export function EmployeeDialog({
  employee,
  onClose,
  onSaved,
}: {
  employee?: EmployeeDetailDto | null;
  onClose: () => void;
  onSaved: (row: EmployeeDetailDto) => void;
}) {
  const positions = useApi<HrPositionDto[]>('/hr/positions');
  const options = useApi<HrOptionsDto>('/hr/options');
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState<EmployeeForm>({
    firstName: employee?.firstName ?? '',
    lastName: employee?.lastName ?? '',
    gender: employee?.gender ?? '',
    birthDate: employee?.birthDate ?? '',
    email: employee?.email ?? '',
    phone: employee?.phone ?? '',
    address: employee?.address ?? '',
    nationalId: employee?.nationalId ?? '',
    hireDate: employee?.hireDate ?? new Date().toISOString().slice(0, 10),
    positionId: employee?.positionId ?? '',
    departmentId: employee?.departmentId ?? '',
    userId: employee?.userId ?? '',
    teacherId: employee?.teacherId ?? '',
    emergencyContact: employee?.emergencyContact ?? '',
    notes: employee?.notes ?? '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof EmployeeForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step === 1) {
      if (!form.firstName.trim() || !form.lastName.trim()) {
        setError({ status: 400, code: 'LOCAL', message: 'Le nom et le prénom sont obligatoires.' });
        return;
      }
      setError(null);
      setStep(2);
      return;
    }
    setSaving(true);
    const body: EmployeeInput = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      gender: (blank(form.gender) as 'F' | 'M' | null) ?? null,
      birthDate: blank(form.birthDate),
      email: blank(form.email),
      phone: blank(form.phone),
      address: blank(form.address),
      nationalId: blank(form.nationalId),
      hireDate: form.hireDate,
      positionId: blank(form.positionId),
      departmentId: blank(form.departmentId),
      userId: blank(form.userId),
      teacherId: blank(form.teacherId),
      emergencyContact: blank(form.emergencyContact),
      notes: blank(form.notes),
    };
    const result = await apiFetch<EmployeeDetailDto>(
      employee ? `/hr/employees/${employee.id}` : '/hr/employees',
      {
        method: employee ? 'PUT' : 'POST',
        body,
      },
    );
    setSaving(false);
    if (result.ok) onSaved(result.data);
    else {
      setError(result.error);
      const stepOne = [
        'firstName',
        'lastName',
        'birthDate',
        'email',
        'phone',
        'address',
        'nationalId',
      ];
      if (result.error.details?.some((d) => stepOne.includes(d.path))) setStep(1);
    }
  }

  return (
    <Dialog open onClose={onClose} title={employee ? 'Modifier la fiche' : 'Nouvel employé'} wide>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <ol className="flex gap-2 text-xs font-medium" aria-label="Étapes">
          {['Identité et coordonnées', 'Poste et liens'].map((label, i) => (
            <li
              key={label}
              aria-current={step === i + 1 ? 'step' : undefined}
              className={`flex-1 rounded-lg px-3 py-2 ${step === i + 1 ? 'bg-primary text-white' : 'bg-surface text-muted'}`}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        {step === 1 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Nom"
              required
              value={form.lastName}
              onChange={(e) => set('lastName')(e.target.value)}
              error={fieldError(error, 'lastName')}
            />
            <Field
              label="Prénom"
              required
              value={form.firstName}
              onChange={(e) => set('firstName')(e.target.value)}
              error={fieldError(error, 'firstName')}
            />
            <SelectField
              label="Sexe"
              value={form.gender}
              onChange={(e) => set('gender')(e.target.value)}
            >
              <option value="">Non renseigné</option>
              <option value="F">Femme</option>
              <option value="M">Homme</option>
            </SelectField>
            <Field
              label="Date de naissance"
              type="date"
              value={form.birthDate}
              onChange={(e) => set('birthDate')(e.target.value)}
              error={fieldError(error, 'birthDate')}
            />
            <Field
              label="E-mail"
              type="email"
              value={form.email}
              onChange={(e) => set('email')(e.target.value)}
              error={fieldError(error, 'email')}
            />
            <Field
              label="Téléphone"
              value={form.phone}
              onChange={(e) => set('phone')(e.target.value)}
              error={fieldError(error, 'phone')}
            />
            <Field
              label="Adresse"
              value={form.address}
              onChange={(e) => set('address')(e.target.value)}
              error={fieldError(error, 'address')}
            />
            <Field
              label="N° de pièce d’identité"
              value={form.nationalId}
              onChange={(e) => set('nationalId')(e.target.value)}
              error={fieldError(error, 'nationalId')}
            />
            <div className="sm:col-span-2">
              <Field
                label="Personne à prévenir en cas d’urgence"
                value={form.emergencyContact}
                onChange={(e) => set('emergencyContact')(e.target.value)}
                hint="Nom et téléphone"
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Date d’embauche"
              type="date"
              required
              value={form.hireDate}
              onChange={(e) => set('hireDate')(e.target.value)}
              error={fieldError(error, 'hireDate')}
            />
            <SelectField
              label="Poste"
              value={form.positionId}
              onChange={(e) => set('positionId')(e.target.value)}
              hint={
                positions.data?.length === 0 ? 'Créez les postes dans « Réglages ».' : undefined
              }
            >
              <option value="">Aucun</option>
              {positions.data
                ?.filter((p) => !p.archived || p.id === form.positionId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </SelectField>
            <SelectField
              label="Département"
              value={form.departmentId}
              onChange={(e) => set('departmentId')(e.target.value)}
            >
              <option value="">Aucun</option>
              {options.data?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Compte EDUCORE"
              value={form.userId}
              onChange={(e) => set('userId')(e.target.value)}
              hint="Permet à l’employé de demander ses congés lui-même."
              error={fieldError(error, 'userId')}
            >
              <option value="">Aucun compte</option>
              {options.data?.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} — {a.email}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Fiche enseignant"
              value={form.teacherId}
              onChange={(e) => set('teacherId')(e.target.value)}
              hint="Si l’employé enseigne aussi."
            >
              <option value="">Aucune</option>
              {options.data?.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </SelectField>
            <div className="sm:col-span-2">
              <TextArea
                label="Notes internes"
                rows={3}
                value={form.notes}
                onChange={set('notes')}
              />
            </div>
          </div>
        )}

        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-between gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={step === 2 ? () => setStep(1) : onClose}
          >
            {step === 2 ? '← Retour' : 'Annuler'}
          </Button>
          <Button type="submit" loading={saving}>
            {step === 1 ? 'Continuer' : employee ? 'Enregistrer' : 'Créer la fiche'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
