'use client';

import {
  TEACHER_STATUSES,
  TEACHER_STATUS_LABELS,
  type PaginatedResult,
  type TeacherDetailDto,
  type TeacherStatus,
  type UserListItem,
} from '@educore/validation';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

interface Values {
  title: string;
  firstName: string;
  lastName: string;
  sex: string;
  email: string;
  phone: string;
  status: TeacherStatus;
  employeeNumber: string;
  specialties: string;
  highestDegree: string;
  experienceYears: string;
  departmentId: string;
  userId: string;
  notes: string;
}

function valuesFrom(t?: TeacherDetailDto): Values {
  return {
    title: t?.title ?? '',
    firstName: t?.firstName ?? '',
    lastName: t?.lastName ?? '',
    sex: t?.sex ?? '',
    email: t?.email ?? '',
    phone: t?.phone ?? '',
    status: t?.status ?? 'adjunct',
    employeeNumber: t?.employeeNumber ?? '',
    specialties: t?.specialties.join(', ') ?? '',
    highestDegree: t?.highestDegree ?? '',
    experienceYears: t?.experienceYears?.toString() ?? '',
    departmentId: t?.departmentId ?? '',
    userId: t?.userId ?? '',
    notes: t?.notes ?? '',
  };
}

/** Création ou modification d'un profil enseignant. */
export function TeacherFormDialog({
  teacher,
  open,
  onClose,
  onSaved,
}: {
  teacher?: TeacherDetailDto;
  open: boolean;
  onClose: () => void;
  onSaved: (t: TeacherDetailDto) => void;
}) {
  const toast = useToast();
  const canUsers = useCan('users.user.read');
  const [values, setValues] = useState<Values>(() => valuesFrom(teacher));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const departments = useApi<PaginatedResult<{ id: string; name: string }>>(
    open ? '/departments?pageSize=100' : null,
  ).data?.data;
  const users = useApi<PaginatedResult<UserListItem>>(
    open && canUsers ? '/users?pageSize=100&sort=lastName' : null,
  ).data?.data;

  const set = (key: keyof Values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  async function submit() {
    setBusy(true);
    setError(null);
    const body = {
      title: values.title,
      firstName: values.firstName,
      lastName: values.lastName,
      sex: values.sex || null,
      email: values.email,
      phone: values.phone,
      status: values.status,
      employeeNumber: values.employeeNumber,
      specialties: values.specialties
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      highestDegree: values.highestDegree,
      experienceYears: values.experienceYears === '' ? null : Number(values.experienceYears),
      departmentId: values.departmentId || null,
      ...(canUsers ? { userId: values.userId || null } : {}),
      notes: values.notes,
    };
    const result = teacher
      ? await apiFetch<TeacherDetailDto>(`/teachers/${teacher.id}`, { method: 'PATCH', body })
      : await apiFetch<TeacherDetailDto>('/teachers', { body });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(teacher ? 'Profil enregistré.' : `${result.data.fullName} ajouté(e).`);
    onSaved(result.data);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={teacher ? 'Modifier le profil' : 'Nouvel enseignant'}
      wide
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr_1fr]">
          <Field
            label="Titre"
            placeholder="Dr, Pr…"
            value={values.title}
            onChange={(e) => set('title')(e.target.value)}
            error={fieldError(error, 'title')}
          />
          <Field
            label="Prénom(s) *"
            value={values.firstName}
            onChange={(e) => set('firstName')(e.target.value)}
            error={fieldError(error, 'firstName')}
          />
          <Field
            label="Nom *"
            value={values.lastName}
            onChange={(e) => set('lastName')(e.target.value)}
            error={fieldError(error, 'lastName')}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Statut *"
            value={values.status}
            onChange={(e) => set('status')(e.target.value)}
          >
            {TEACHER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TEACHER_STATUS_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Sexe" value={values.sex} onChange={(e) => set('sex')(e.target.value)}>
            <option value="">—</option>
            <option value="F">Femme</option>
            <option value="M">Homme</option>
          </SelectField>
          <Field
            label="Matricule enseignant"
            value={values.employeeNumber}
            onChange={(e) => set('employeeNumber')(e.target.value)}
            error={fieldError(error, 'employeeNumber')}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="E-mail"
            type="email"
            value={values.email}
            onChange={(e) => set('email')(e.target.value)}
            error={fieldError(error, 'email')}
          />
          <Field
            label="Téléphone"
            value={values.phone}
            onChange={(e) => set('phone')(e.target.value)}
            error={fieldError(error, 'phone')}
          />
        </div>
        <Field
          label="Spécialités"
          hint="Séparées par des virgules : Anatomie, Physiologie…"
          value={values.specialties}
          onChange={(e) => set('specialties')(e.target.value)}
          error={fieldError(error, 'specialties')}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Diplôme le plus élevé"
            value={values.highestDegree}
            onChange={(e) => set('highestDegree')(e.target.value)}
            error={fieldError(error, 'highestDegree')}
          />
          <Field
            label="Années d’expérience"
            type="number"
            min={0}
            value={values.experienceYears}
            onChange={(e) => set('experienceYears')(e.target.value)}
            error={fieldError(error, 'experienceYears')}
          />
          <SelectField
            label="Département"
            value={values.departmentId}
            onChange={(e) => set('departmentId')(e.target.value)}
            error={fieldError(error, 'departmentId')}
          >
            <option value="">—</option>
            {departments?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </SelectField>
        </div>
        {canUsers && (
          <SelectField
            label="Compte utilisateur"
            hint="Le compte permet à l’enseignant de se connecter (appel, notes, disponibilités). Attribuez-lui aussi le rôle Enseignant dans Utilisateurs."
            value={values.userId}
            onChange={(e) => set('userId')(e.target.value)}
            error={fieldError(error, 'userId')}
          >
            <option value="">Aucun compte</option>
            {users?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.lastName} {u.firstName} — {u.email}
              </option>
            ))}
          </SelectField>
        )}
        <TextArea
          label="Notes"
          value={values.notes}
          onChange={set('notes')}
          rows={2}
          error={fieldError(error, 'notes')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
