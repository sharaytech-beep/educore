'use client';

import {
  ENROLLMENT_STATUS_LABELS,
  ENROLLMENT_TYPES,
  ENROLLMENT_TYPE_LABELS,
  GUARDIAN_RELATIONSHIPS,
  GUARDIAN_RELATIONSHIP_LABELS,
  STUDENT_DOCUMENT_STATUS_LABELS,
  STUDENT_STATUS_LABELS,
  type EnrollmentDto,
  type EnrollmentType,
  type GuardianLinkDto,
  type GuardianOption,
  type GuardianRelationship,
  type StudentDetail,
  type StudentDocumentDto,
  type StudentStatus,
} from '@educore/validation';
import {
  Camera,
  Check,
  ExternalLink,
  FileUp,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';
import { StudentIssuedDocuments } from '@/components/documents/student-documents';
import { StudentAccountButton } from './account-access';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { StudentAttendance } from '@/components/attendance/student-attendance';
import { StudentGrades } from '@/components/grades/student-grades';
import { StudentFinances } from '@/components/finance/student-finances';
import {
  PlacementFields,
  StudentStatusBadge,
  emptyPlacement,
  frDate,
  fullName,
  useClasses,
  type PlacementValue,
} from './shared';
import {
  BackgroundFields,
  IdentityFields,
  studentPayload,
  valuesFrom,
  type StudentValues,
} from './student-form';

type Update = (student: StudentDetail) => void;

const TABS = [
  { key: 'identity', label: 'Identité' },
  { key: 'enrollments', label: 'Inscriptions' },
  { key: 'documents', label: 'Pièces' },
  { key: 'guardians', label: 'Tuteurs' },
  { key: 'attendance', label: 'Absences' },
  { key: 'grades', label: 'Notes' },
  { key: 'finances', label: 'Finances' },
  { key: 'issued', label: 'Documents émis' },
  { key: 'history', label: 'Historique' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

/** Fiche d'un étudiant : identité, inscriptions, pièces, tuteurs et historique des statuts. */
export function StudentDetailView({ id }: { id: string }) {
  const { data, error, loading, reload, mutate } = useApi<StudentDetail>(`/students/${id}`);
  const [tab, setTab] = useState<TabKey>('identity');
  const canAttendance = useCan('attendance.record.read');
  const canGrades = useCan('grades.grade.read');
  const canFinances = useCan('finance.invoice.read');
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const update: Update = (s) => mutate(s);
  return (
    <div className="space-y-6">
      <Header student={data} update={update} />
      <div
        role="tablist"
        aria-label="Sections de la fiche"
        className="flex flex-wrap gap-1 border-b border-line"
      >
        {TABS.filter(
          (t) =>
            (t.key !== 'attendance' || canAttendance) &&
            (t.key !== 'grades' || canGrades) &&
            (t.key !== 'finances' || canFinances),
        ).map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              '-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              tab === t.key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-navy',
            )}
          >
            {t.label}
            {t.key === 'documents' && data.documents.length > 0 && (
              <span className="ml-1.5 text-xs text-muted">{data.documents.length}</span>
            )}
            {t.key === 'guardians' && data.guardians.length > 0 && (
              <span className="ml-1.5 text-xs text-muted">{data.guardians.length}</span>
            )}
          </button>
        ))}
      </div>
      {tab === 'identity' && <Identity student={data} update={update} />}
      {tab === 'enrollments' && <Enrollments student={data} update={update} />}
      {tab === 'documents' && <Documents student={data} update={update} />}
      {tab === 'guardians' && <Guardians student={data} update={update} />}
      {tab === 'attendance' && <StudentAttendance studentId={data.id} />}
      {tab === 'grades' && <StudentGrades studentId={data.id} />}
      {tab === 'finances' && <StudentFinances student={data} />}
      {tab === 'issued' && <StudentIssuedDocuments student={data} />}
      {tab === 'history' && <History student={data} />}
    </div>
  );
}

// ─── En-tête ───────────────────────────────────────────────────────────────────

function Header({ student, update }: { student: StudentDetail; update: Update }) {
  const canUpdate = useCan('students.student.update');
  const canStatus = useCan('students.status.change');
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const current = student.enrollments.find((e) => e.status === 'active' && !e.isSecondary);

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    const result = await apiForm<StudentDetail>(`/students/${student.id}/photo`, form, 'PUT');
    setUploading(false);
    if (input.current) input.current.value = '';
    if (!result.ok) return toast.error(result.error.message);
    update(result.data);
    toast.success('Photo enregistrée.');
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-5">
        <div className="relative">
          {student.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- image servie par l'API après contrôle des droits
            <img
              src={student.photoUrl}
              alt={`Photo de ${student.firstName} ${student.lastName}`}
              className="size-24 rounded-xl object-cover ring-1 ring-line"
            />
          ) : (
            <div className="flex size-24 items-center justify-center rounded-xl bg-primary-light text-2xl font-semibold text-primary">
              {student.firstName[0]}
              {student.lastName[0]}
            </div>
          )}
          {canUpdate && (
            <>
              <input
                ref={input}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label="Choisir une photo"
                onChange={(e) => void uploadPhoto(e.target.files?.[0])}
              />
              <button
                type="button"
                title="Changer la photo"
                aria-label="Changer la photo"
                disabled={uploading}
                onClick={() => input.current?.click()}
                className="absolute -bottom-2 -right-2 rounded-full bg-white p-1.5 text-primary shadow-card ring-1 ring-line hover:bg-surface"
              >
                <Camera className="size-4" />
              </button>
            </>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold text-navy">{fullName(student)}</h2>
            <StudentStatusBadge status={student.status} />
            {student.applicationId && <Badge tone="info">Issu d’une admission</Badge>}
            {student.hasAccount && <Badge tone="neutral">Compte en ligne</Badge>}
          </div>
          <p className="text-sm text-muted">
            Matricule{' '}
            <span className="font-semibold tabular-nums text-navy">{student.matricule}</span>
            {student.birthDate && <> · né(e) le {frDate(student.birthDate)}</>}
            {student.birthPlace && <> à {student.birthPlace}</>}
          </p>
          <p className="text-sm text-navy">
            {current ? (
              <>
                {current.programName} · {current.levelName} ·{' '}
                {current.className ?? (
                  <span className="font-medium text-warning">classe à affecter</span>
                )}{' '}
                <span className="text-muted">({current.academicYearName})</span>
              </>
            ) : (
              <span className="text-muted">Aucune inscription en cours.</span>
            )}
          </p>
        </div>
        <StudentAccountButton student={student} onChange={update} />
        {canStatus && student.allowedTransitions.length > 0 && (
          <Button
            variant="secondary"
            icon={<RefreshCw className="size-4" />}
            onClick={() => setStatusOpen(true)}
          >
            Changer le statut
          </Button>
        )}
      </div>
      <StatusDialog
        open={statusOpen}
        student={student}
        onClose={() => setStatusOpen(false)}
        onDone={(s) => {
          update(s);
          setStatusOpen(false);
          toast.success(`Statut : ${STUDENT_STATUS_LABELS[s.status]}.`);
        }}
      />
    </Card>
  );
}

function StatusDialog({
  open,
  student,
  onClose,
  onDone,
}: {
  open: boolean;
  student: StudentDetail;
  onClose: () => void;
  onDone: Update;
}) {
  const [status, setStatus] = useState<StudentStatus | ''>('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<StudentDetail>(`/students/${student.id}/status`, {
      body: { status, reason },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setStatus('');
    setReason('');
    onDone(result.data);
  }

  const closing =
    status === 'graduated' ||
    status === 'dropped_out' ||
    status === 'excluded' ||
    status === 'transferred';
  return (
    <Dialog open={open} onClose={onClose} title="Changer le statut">
      <div className="space-y-4">
        <SelectField
          label="Nouveau statut"
          value={status}
          onChange={(e) => setStatus(e.target.value as StudentStatus)}
        >
          <option value="">Choisir…</option>
          {student.allowedTransitions.map((s) => (
            <option key={s} value={s}>
              {STUDENT_STATUS_LABELS[s]}
            </option>
          ))}
        </SelectField>
        <Field
          label="Motif"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={fieldError(error, 'reason')}
          hint="Conservé dans l’historique du dossier."
        />
        {closing && (
          <Alert tone="warning">Les inscriptions en cours seront closes (fin de parcours).</Alert>
        )}
        {error && !error.details?.length && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={busy} disabled={!status || !reason.trim()} onClick={() => void submit()}>
            Enregistrer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ─── Identité ──────────────────────────────────────────────────────────────────

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-navy">{children || '—'}</dd>
    </div>
  );
}

function Identity({ student, update }: { student: StudentDetail; update: Update }) {
  const canUpdate = useCan('students.student.update');
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<StudentValues>(() => valuesFrom(student));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<StudentDetail>(`/students/${student.id}`, {
      method: 'PATCH',
      body: studentPayload(values),
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    update(result.data);
    setEditing(false);
    toast.success('Dossier mis à jour.');
  }

  if (editing) {
    return (
      <Card title="Modifier le dossier">
        <div className="space-y-6">
          <IdentityFields values={values} onChange={setValues} error={error} />
          <h3 className="text-sm font-semibold text-navy">Parcours</h3>
          <BackgroundFields values={values} onChange={setValues} error={error} />
          {error && !error.details?.length && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setValues(valuesFrom(student));
                setEditing(false);
              }}
            >
              Annuler
            </Button>
            <Button loading={busy} icon={<Check className="size-4" />} onClick={() => void save()}>
              Enregistrer
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card
        title="Identité et contacts"
        actions={
          canUpdate ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<Pencil className="size-4" />}
              onClick={() => {
                setValues(valuesFrom(student));
                setEditing(true);
              }}
            >
              Modifier
            </Button>
          ) : undefined
        }
      >
        <dl className="grid gap-4 sm:grid-cols-2">
          <Info label="Nom">{student.lastName.toUpperCase()}</Info>
          <Info label="Prénom(s)">{student.firstName}</Info>
          <Info label="Sexe">
            {student.sex === 'F' ? 'Féminin' : student.sex === 'M' ? 'Masculin' : null}
          </Info>
          <Info label="Naissance">
            {student.birthDate
              ? `${frDate(student.birthDate)}${student.birthPlace ? ` à ${student.birthPlace}` : ''}`
              : null}
          </Info>
          <Info label="Nationalité">{student.nationality}</Info>
          <Info label="Pièce d’identité">{student.nationalId}</Info>
          <Info label="Téléphone">{student.phone}</Info>
          <Info label="E-mail">{student.email}</Info>
          <Info label="Adresse">{student.address}</Info>
          <Info label="Contact d’urgence">
            {[student.emergencyContactName, student.emergencyContactPhone]
              .filter(Boolean)
              .join(' · ')}
          </Info>
        </dl>
      </Card>
      <Card title="Parcours">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Info label="Dernier diplôme">
            {student.lastDiploma}
            {student.diplomaYear ? ` (${student.diplomaYear})` : ''}
          </Info>
          <Info label="Établissement précédent">{student.previousSchool}</Info>
          <Info label="Catégorie tarifaire">{student.category}</Info>
          <Info label="Dossier créé le">{frDate(student.createdAt)}</Info>
          <Info label="Candidature">
            {student.applicationId ? (
              <Link
                href={`/admissions/candidatures/${student.applicationId}`}
                className="text-primary hover:underline"
              >
                Voir le dossier d’admission
              </Link>
            ) : null}
          </Info>
          <div className="sm:col-span-2">
            <Info label="Observations">{student.notes}</Info>
          </div>
        </dl>
      </Card>
    </div>
  );
}

// ─── Inscriptions ──────────────────────────────────────────────────────────────

function Enrollments({ student, update }: { student: StudentDetail; update: Update }) {
  const canEnroll = useCan('students.enrollment.create');
  const canUpdate = useCan('students.enrollment.update');
  const [open, setOpen] = useState(false);
  const [moving, setMoving] = useState<EnrollmentDto | null>(null);
  const [cancelling, setCancelling] = useState<EnrollmentDto | null>(null);
  const toast = useToast();

  return (
    <Card
      title="Inscriptions"
      description="Une seule inscription principale par année ; le double cursus passe par une inscription secondaire."
      actions={
        canEnroll &&
        student.status !== 'excluded' &&
        student.status !== 'transferred' &&
        student.status !== 'graduated' ? (
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>
            Nouvelle inscription
          </Button>
        ) : undefined
      }
    >
      {student.enrollments.length === 0 ? (
        <EmptyState title="Aucune inscription">
          Inscrivez l’étudiant dans une classe pour qu’il apparaisse dans les effectifs.
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Année</Th>
              <Th>Formation</Th>
              <Th>Classe</Th>
              <Th>Type</Th>
              <Th>Date</Th>
              <Th>État</Th>
              {canUpdate && <Th align="right">Actions</Th>}
            </tr>
          </THead>
          <tbody>
            {student.enrollments.map((e) => (
              <Tr key={e.id}>
                <Td>{e.academicYearName}</Td>
                <Td>
                  <p>{e.programName}</p>
                  <p className="text-xs text-muted">
                    {e.levelName}
                    {e.isSecondary && ' · inscription secondaire'}
                  </p>
                </Td>
                <Td>
                  {e.className ?? <span className="font-medium text-warning">À affecter</span>}
                </Td>
                <Td>{ENROLLMENT_TYPE_LABELS[e.type]}</Td>
                <Td>{frDate(e.enrolledOn)}</Td>
                <Td>
                  <Badge
                    tone={
                      e.status === 'active'
                        ? 'success'
                        : e.status === 'cancelled'
                          ? 'danger'
                          : 'neutral'
                    }
                  >
                    {ENROLLMENT_STATUS_LABELS[e.status]}
                  </Badge>
                  {e.cancelReason && <p className="mt-1 text-xs text-muted">{e.cancelReason}</p>}
                </Td>
                {canUpdate && (
                  <Td align="right">
                    {e.status === 'active' && (
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setMoving(e)}>
                          {e.classId ? 'Changer de classe' : 'Affecter'}
                        </Button>
                        <Button size="sm" variant="subtle" onClick={() => setCancelling(e)}>
                          Annuler
                        </Button>
                      </div>
                    )}
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <EnrollDialog
        open={open}
        student={student}
        onClose={() => setOpen(false)}
        onDone={(s) => {
          update(s);
          setOpen(false);
          toast.success('Inscription enregistrée.');
        }}
      />
      {moving && (
        <MoveDialog
          enrollment={moving}
          onClose={() => setMoving(null)}
          onDone={(s) => {
            update(s);
            setMoving(null);
            toast.success('Classe mise à jour.');
          }}
        />
      )}
      {cancelling && (
        <CancelDialog
          enrollment={cancelling}
          onClose={() => setCancelling(null)}
          onDone={(s) => {
            update(s);
            setCancelling(null);
            toast.success('Inscription annulée.');
          }}
        />
      )}
    </Card>
  );
}

function EnrollDialog({
  open,
  student,
  onClose,
  onDone,
}: {
  open: boolean;
  student: StudentDetail;
  onClose: () => void;
  onDone: Update;
}) {
  const [placement, setPlacement] = useState<PlacementValue>(emptyPlacement);
  const hasActive = student.enrollments.some((e) => e.status === 'active' && !e.isSecondary);
  const [type, setType] = useState<EnrollmentType>(hasActive ? 're_enrollment' : 'first');
  const [secondary, setSecondary] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<StudentDetail>(`/students/${student.id}/enrollments`, {
      body: { ...placement, type, isSecondary: secondary },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setPlacement(emptyPlacement);
    onDone(result.data);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Nouvelle inscription" wide>
      <div className="space-y-4">
        <PlacementFields
          value={placement}
          onChange={setPlacement}
          errors={{ classId: fieldError(error, 'classId') }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Type"
            value={type}
            onChange={(e) => setType(e.target.value as EnrollmentType)}
          >
            {ENROLLMENT_TYPES.filter((t) => t !== 'suspension').map((t) => (
              <option key={t} value={t}>
                {ENROLLMENT_TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
          <div className="self-end pb-2">
            <CheckboxField
              label="Inscription secondaire (double cursus)"
              checked={secondary}
              onChange={setSecondary}
            />
          </div>
        </div>
        {(type === 'program_change' || type === 'transfer') && (
          <Alert tone="info">
            L’inscription principale en cours cette année sera close et liée à la nouvelle.
          </Alert>
        )}
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            loading={busy}
            disabled={!Object.values(placement).every(Boolean)}
            onClick={() => void submit()}
          >
            Inscrire
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function MoveDialog({
  enrollment,
  onClose,
  onDone,
}: {
  enrollment: EnrollmentDto;
  onClose: () => void;
  onDone: Update;
}) {
  const classes = useClasses(enrollment.academicYearId, enrollment.programId, enrollment.levelId);
  const [classId, setClassId] = useState(enrollment.classId ?? '');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<StudentDetail>(`/enrollments/${enrollment.id}`, {
      method: 'PATCH',
      body: { classId },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone(result.data);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={enrollment.classId ? 'Changer de classe' : 'Affecter à une classe'}
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          {enrollment.programName} · {enrollment.levelName} · {enrollment.academicYearName}
        </p>
        <SelectField label="Classe" value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">Choisir…</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.capacity !== null ? ` · ${c.capacity} places` : ''}
            </option>
          ))}
        </SelectField>
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            loading={busy}
            disabled={!classId || classId === enrollment.classId}
            onClick={() => void submit()}
          >
            Enregistrer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function CancelDialog({
  enrollment,
  onClose,
  onDone,
}: {
  enrollment: EnrollmentDto;
  onClose: () => void;
  onDone: Update;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<StudentDetail>(`/enrollments/${enrollment.id}/cancel`, {
      body: { reason },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error.message);
    onDone(result.data);
  }

  return (
    <Dialog open onClose={onClose} title="Annuler l’inscription">
      <div className="space-y-4">
        <p className="text-sm text-navy">
          {enrollment.programName} · {enrollment.levelName} ({enrollment.academicYearName}).
          L’inscription reste visible, marquée « annulée ».
        </p>
        <Field label="Motif" required value={reason} onChange={(e) => setReason(e.target.value)} />
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Retour
          </Button>
          <Button
            variant="danger"
            loading={busy}
            disabled={!reason.trim()}
            onClick={() => void submit()}
          >
            Annuler l’inscription
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ─── Pièces ────────────────────────────────────────────────────────────────────

const DOC_TONES = { pending: 'warning', validated: 'success', rejected: 'danger' } as const;

function Documents({ student, update }: { student: StudentDetail; update: Update }) {
  const canUpdate = useCan('students.student.update');
  const canValidate = useCan('students.document.validate');
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState<StudentDocumentDto | null>(null);
  const [removing, setRemoving] = useState<StudentDocumentDto | null>(null);

  async function upload() {
    if (!file) return;
    setBusy(true);
    const form = new FormData();
    form.append('label', label);
    form.append('file', file);
    const result = await apiForm<StudentDetail>(`/students/${student.id}/documents`, form);
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    update(result.data);
    setLabel('');
    setFile(null);
    if (input.current) input.current.value = '';
    toast.success('Pièce ajoutée.');
  }

  async function review(
    doc: StudentDocumentDto,
    status: 'validated' | 'rejected',
    comment?: string,
  ) {
    const result = await apiFetch<StudentDetail>(
      `/students/${student.id}/documents/${doc.id}/review`,
      {
        body: { status, comment },
      },
    );
    if (!result.ok) {
      toast.error(result.error.message);
      return false;
    }
    update(result.data);
    toast.success(status === 'validated' ? 'Pièce validée.' : 'Pièce refusée.');
    return true;
  }

  async function remove(doc: StudentDocumentDto) {
    const result = await apiFetch<StudentDetail>(`/students/${student.id}/documents/${doc.id}`, {
      method: 'DELETE',
    });
    if (!result.ok) return toast.error(result.error.message);
    update(result.data);
    setRemoving(null);
    toast.success('Pièce retirée.');
  }

  return (
    <Card
      title="Pièces du dossier"
      description="PDF ou image, 10 Mo au plus. Les pièces validées à l’admission sont reprises."
    >
      {canUpdate && (
        <div className="mb-5 flex flex-wrap items-end gap-3 rounded-lg bg-surface p-3">
          <div className="min-w-56 flex-1">
            <Field
              label="Intitulé"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Certificat médical…"
            />
          </div>
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-navy">Fichier</span>
            <input
              ref={input}
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block text-sm text-navy file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary file:shadow-sm"
            />
          </div>
          <Button
            loading={busy}
            disabled={!file || !label.trim()}
            icon={<FileUp className="size-4" />}
            onClick={() => void upload()}
          >
            Ajouter
          </Button>
        </div>
      )}
      {student.documents.length === 0 ? (
        <EmptyState title="Aucune pièce">Les pièces déposées apparaissent ici.</EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {student.documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-navy">{d.label}</p>
                <p className="text-xs text-muted">
                  {d.fileName} · {Math.max(1, Math.round(d.sizeBytes / 1024))} Ko ·{' '}
                  {frDate(d.createdAt)}
                  {d.source === 'admission' && ' · reprise de l’admission'}
                </p>
                {d.comment && <p className="mt-1 text-xs text-danger">{d.comment}</p>}
              </div>
              <Badge tone={DOC_TONES[d.status]}>{STUDENT_DOCUMENT_STATUS_LABELS[d.status]}</Badge>
              <a
                href={`/api/v1/students/${student.id}/documents/${d.id}/file`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Ouvrir <ExternalLink className="size-3.5" />
              </a>
              {canValidate && d.status !== 'validated' && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Check className="size-4" />}
                  onClick={() => void review(d, 'validated')}
                >
                  Valider
                </Button>
              )}
              {canValidate && d.status !== 'rejected' && (
                <Button
                  size="sm"
                  variant="subtle"
                  icon={<X className="size-4" />}
                  onClick={() => setRejecting(d)}
                >
                  Refuser
                </Button>
              )}
              {canUpdate && (
                <Button
                  size="sm"
                  variant="subtle"
                  aria-label={`Retirer ${d.label}`}
                  icon={<Trash2 className="size-4" />}
                  onClick={() => setRemoving(d)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {rejecting && (
        <RejectDialog
          doc={rejecting}
          onClose={() => setRejecting(null)}
          onSubmit={async (comment) => {
            if (await review(rejecting, 'rejected', comment)) setRejecting(null);
          }}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        title="Retirer la pièce"
        message={`« ${removing?.label ?? ''} » ne sera plus affichée dans le dossier (le fichier reste archivé).`}
        confirmLabel="Retirer"
        danger
        onConfirm={() => removing && void remove(removing)}
        onClose={() => setRemoving(null)}
      />
    </Card>
  );
}

function RejectDialog({
  doc,
  onClose,
  onSubmit,
}: {
  doc: StudentDocumentDto;
  onClose: () => void;
  onSubmit: (comment: string) => Promise<void>;
}) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onClose={onClose} title={`Refuser « ${doc.label} »`}>
      <div className="space-y-4">
        <Field
          label="Motif du refus"
          required
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="danger"
            loading={busy}
            disabled={!comment.trim()}
            onClick={async () => {
              setBusy(true);
              await onSubmit(comment);
              setBusy(false);
            }}
          >
            Refuser
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ─── Tuteurs ───────────────────────────────────────────────────────────────────

function Guardians({ student, update }: { student: StudentDetail; update: Update }) {
  const canManage = useCan('students.guardian.manage');
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<GuardianLinkDto | null>(null);

  async function patch(link: GuardianLinkDto, body: Record<string, unknown>) {
    const result = await apiFetch<StudentDetail>(`/student-guardians/${link.id}`, {
      method: 'PATCH',
      body,
    });
    if (!result.ok) return toast.error(result.error.message);
    update(result.data);
  }

  async function remove(link: GuardianLinkDto) {
    const result = await apiFetch<StudentDetail>(`/student-guardians/${link.id}`, {
      method: 'DELETE',
    });
    if (!result.ok) return toast.error(result.error.message);
    update(result.data);
    setRemoving(null);
    toast.success('Tuteur retiré du dossier.');
  }

  return (
    <Card
      title="Parents et tuteurs"
      description="Le tuteur principal reçoit les communications. Les droits règlent ce qu’il verra sur le portail parent."
      actions={
        canManage ? (
          <Button size="sm" icon={<UserPlus className="size-4" />} onClick={() => setOpen(true)}>
            Ajouter un tuteur
          </Button>
        ) : undefined
      }
    >
      {student.guardians.length === 0 ? (
        <EmptyState title="Aucun tuteur">Ajoutez un parent ou un tuteur légal.</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {student.guardians.map((g) => (
            <div key={g.id} className="space-y-3 rounded-lg border border-line p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-navy">
                    {g.lastName.toUpperCase()} {g.firstName}
                  </p>
                  <p className="text-sm text-muted">
                    {GUARDIAN_RELATIONSHIP_LABELS[g.relationship]}
                    {g.profession && ` · ${g.profession}`}
                  </p>
                </div>
                {g.isPrimary ? (
                  <Badge tone="info">Principal</Badge>
                ) : (
                  canManage && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Star className="size-4" />}
                      onClick={() => void patch(g, { isPrimary: true })}
                    >
                      Principal
                    </Button>
                  )
                )}
              </div>
              <p className="text-sm text-navy">
                {[g.phone, g.email].filter(Boolean).join(' · ') || '—'}
              </p>
              {g.otherStudents.length > 0 && (
                <p className="text-xs text-muted">
                  Suit aussi :{' '}
                  {g.otherStudents.map((s, i) => (
                    <span key={s.id}>
                      {i > 0 && ', '}
                      <Link href={`/etudiants/${s.id}`} className="text-primary hover:underline">
                        {s.name}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {(
                  [
                    ['canViewResults', 'Résultats'],
                    ['canViewAttendance', 'Assiduité'],
                    ['canViewFinance', 'Finances'],
                  ] as const
                ).map(([key, text]) => (
                  <CheckboxField
                    key={key}
                    label={text}
                    checked={g[key]}
                    disabled={!canManage}
                    onChange={(value) => void patch(g, { [key]: value })}
                  />
                ))}
              </div>
              {canManage && (
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="subtle"
                    icon={<Trash2 className="size-4" />}
                    onClick={() => setRemoving(g)}
                  >
                    Retirer
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {open && (
        <GuardianDialog
          student={student}
          onClose={() => setOpen(false)}
          onDone={(s) => {
            update(s);
            setOpen(false);
            toast.success('Tuteur ajouté.');
          }}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        title="Retirer le tuteur"
        message={`${removing ? `${removing.firstName} ${removing.lastName}` : ''} ne sera plus lié à ce dossier.`}
        confirmLabel="Retirer"
        danger
        onConfirm={() => removing && void remove(removing)}
        onClose={() => setRemoving(null)}
      />
    </Card>
  );
}

function GuardianDialog({
  student,
  onClose,
  onDone,
}: {
  student: StudentDetail;
  onClose: () => void;
  onDone: Update;
}) {
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [q, setQ] = useState(student.lastName);
  const [existing, setExisting] = useState<GuardianOption | null>(null);
  const [guardian, setGuardian] = useState({
    firstName: '',
    lastName: student.lastName,
    phone: '',
    email: '',
    profession: '',
  });
  const [relationship, setRelationship] = useState<GuardianRelationship>('mother');
  const [isPrimary, setPrimary] = useState(student.guardians.length === 0);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const search = useApi<GuardianOption[]>(
    mode === 'existing' && q.trim().length >= 2
      ? `/guardians?q=${encodeURIComponent(q.trim())}`
      : null,
  );

  async function submit() {
    setBusy(true);
    setError(null);
    const body =
      mode === 'existing'
        ? { guardianId: existing?.id, relationship, isPrimary }
        : {
            guardian: {
              ...guardian,
              phone: guardian.phone || null,
              email: guardian.email || null,
              profession: guardian.profession || null,
            },
            relationship,
            isPrimary,
          };
    const result = await apiFetch<StudentDetail>(`/students/${student.id}/guardians`, { body });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone(result.data);
  }

  const ready =
    mode === 'existing' ? !!existing : !!guardian.firstName.trim() && !!guardian.lastName.trim();
  return (
    <Dialog open onClose={onClose} title="Ajouter un tuteur" wide>
      <div className="space-y-4">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={mode === 'new' ? 'primary' : 'secondary'}
            onClick={() => setMode('new')}
          >
            Nouveau tuteur
          </Button>
          <Button
            size="sm"
            variant={mode === 'existing' ? 'primary' : 'secondary'}
            onClick={() => setMode('existing')}
          >
            Tuteur déjà enregistré (fratrie)
          </Button>
        </div>
        {mode === 'new' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Nom"
              required
              value={guardian.lastName}
              onChange={(e) => setGuardian({ ...guardian, lastName: e.target.value })}
              error={fieldError(error, 'guardian.lastName')}
            />
            <Field
              label="Prénom(s)"
              required
              value={guardian.firstName}
              onChange={(e) => setGuardian({ ...guardian, firstName: e.target.value })}
              error={fieldError(error, 'guardian.firstName')}
            />
            <Field
              label="Téléphone"
              type="tel"
              value={guardian.phone}
              onChange={(e) => setGuardian({ ...guardian, phone: e.target.value })}
            />
            <Field
              label="E-mail"
              type="email"
              value={guardian.email}
              onChange={(e) => setGuardian({ ...guardian, email: e.target.value })}
              error={fieldError(error, 'guardian.email')}
            />
            <Field
              label="Profession"
              value={guardian.profession}
              onChange={(e) => setGuardian({ ...guardian, profession: e.target.value })}
            />
          </div>
        ) : (
          <div className="space-y-2">
            <Field
              label="Rechercher (nom, téléphone, e-mail)"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <ul className="max-h-48 divide-y divide-line overflow-auto rounded-lg border border-line">
              {(search.data ?? []).map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => setExisting(g)}
                    className={cn(
                      'w-full px-3 py-2 text-left text-sm hover:bg-surface',
                      existing?.id === g.id && 'bg-primary-light',
                    )}
                  >
                    <span className="font-medium text-navy">{g.name}</span>
                    <span className="text-muted">
                      {' '}
                      {[g.phone, g.email].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                </li>
              ))}
              {search.data?.length === 0 && (
                <li className="px-3 py-2 text-sm text-muted">Aucun tuteur trouvé.</li>
              )}
            </ul>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Lien avec l’étudiant"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value as GuardianRelationship)}
          >
            {GUARDIAN_RELATIONSHIPS.map((r) => (
              <option key={r} value={r}>
                {GUARDIAN_RELATIONSHIP_LABELS[r]}
              </option>
            ))}
          </SelectField>
          <div className="self-end pb-2">
            <CheckboxField label="Tuteur principal" checked={isPrimary} onChange={setPrimary} />
          </div>
        </div>
        {error && !error.details?.length && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={busy} disabled={!ready} onClick={() => void submit()}>
            Ajouter
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ─── Historique ────────────────────────────────────────────────────────────────

function History({ student }: { student: StudentDetail }) {
  return (
    <Card
      title="Historique des statuts"
      description="Chaque changement est conservé, avec son motif et son auteur."
    >
      <ol className="space-y-4">
        {[...student.statusHistory].reverse().map((h) => (
          <li key={h.id} className="flex gap-3">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden />
            <div>
              <p className="text-sm text-navy">
                {h.fromStatus ? (
                  <>
                    {STUDENT_STATUS_LABELS[h.fromStatus]} →{' '}
                    <strong>{STUDENT_STATUS_LABELS[h.toStatus]}</strong>
                  </>
                ) : (
                  <strong>Dossier créé ({STUDENT_STATUS_LABELS[h.toStatus]})</strong>
                )}
              </p>
              <p className="text-xs text-muted">
                {new Date(h.createdAt).toLocaleString('fr-SN', {
                  timeZone: 'Africa/Dakar',
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
                {h.actorName && ` · ${h.actorName}`}
              </p>
              {h.reason && <p className="mt-0.5 text-sm text-muted">{h.reason}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
