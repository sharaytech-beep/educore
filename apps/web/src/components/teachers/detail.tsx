'use client';

import {
  TEACHER_CONTRACT_TYPES,
  TEACHER_CONTRACT_TYPE_LABELS,
  TEACHER_DOCUMENT_KINDS,
  TEACHER_DOCUMENT_KIND_LABELS,
  WEEKDAY_LABELS,
  type TeacherAvailabilityDto,
  type TeacherContractDto,
  type TeacherContractType,
  type TeacherDetailDto,
  type TeacherDocumentKind,
  type TeacherWorkloadDto,
} from '@educore/validation';
import {
  Archive,
  CalendarCheck,
  CalendarClock,
  Hourglass,
  TrendingUp,
  ExternalLink,
  FileUp,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { IconAction } from '@/components/institution/row-actions';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { DateDisplay, MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { KpiCard } from '@/components/ui/kpi-card';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { AssignmentsTable } from './assignments';
import { HoursTable } from './hours';
import { TeacherStatusBadge, formatHours } from './shared';
import { TeacherFormDialog } from './teacher-form';

type TabKey = 'profile' | 'contracts' | 'availability' | 'assignments' | 'hours';

/** Fiche d'un enseignant : profil et pièces, contrats, disponibilités, affectations et bilan, heures. */
export function TeacherDetailView({ id }: { id: string }) {
  const { data, error, loading, reload, mutate } = useApi<TeacherDetailDto>(`/teachers/${id}`);
  const canPayroll = useCan('teachers.payroll.read');
  const [tab, setTab] = useState<TabKey>('profile');
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const tabs: { key: TabKey; label: string }[] = [
    { key: 'profile', label: 'Profil' },
    ...(canPayroll ? [{ key: 'contracts' as const, label: 'Contrats' }] : []),
    { key: 'availability', label: 'Disponibilités' },
    { key: 'assignments', label: 'Affectations et bilan' },
    { key: 'hours', label: 'Heures' },
  ];
  return (
    <div className="space-y-6">
      <Header teacher={data} update={mutate} />
      <div
        role="tablist"
        aria-label="Sections de la fiche"
        className="flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((t) => (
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
          </button>
        ))}
      </div>
      {tab === 'profile' && <Profile teacher={data} update={mutate} />}
      {tab === 'contracts' && <Contracts teacher={data} />}
      {tab === 'availability' && <Availability teacher={data} />}
      {tab === 'assignments' && <Workload teacher={data} />}
      {tab === 'hours' && <HoursTable teacherId={data.id} />}
    </div>
  );
}

function Header({
  teacher,
  update,
}: {
  teacher: TeacherDetailDto;
  update: (t: TeacherDetailDto) => void;
}) {
  const canManage = useCan('teachers.teacher.manage');
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function toggleArchive() {
    setBusy(true);
    const result = await apiFetch<TeacherDetailDto>(
      `/teachers/${teacher.id}/${teacher.archivedAt ? 'restore' : 'archive'}`,
      { method: 'POST' },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(teacher.archivedAt ? 'Enseignant restauré.' : 'Enseignant archivé.');
    setConfirm(false);
    update(result.data);
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-navy">{teacher.fullName}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <TeacherStatusBadge status={teacher.status} />
            {teacher.archivedAt && <Badge tone="danger">Archivé</Badge>}
            {teacher.employeeNumber && (
              <span className="tabular-nums">{teacher.employeeNumber}</span>
            )}
            {teacher.departmentName && <span>· {teacher.departmentName}</span>}
            {teacher.hasAccount ? (
              <span>· Compte : {teacher.userEmail}</span>
            ) : (
              <span>· Sans compte de connexion</span>
            )}
          </div>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              Modifier le profil
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(true)}>
              {teacher.archivedAt ? (
                <RotateCcw className="size-4" />
              ) : (
                <Archive className="size-4" />
              )}
              {teacher.archivedAt ? 'Restaurer' : 'Archiver'}
            </Button>
          </div>
        )}
      </div>
      {editing && (
        <TeacherFormDialog
          open
          teacher={teacher}
          onClose={() => setEditing(false)}
          onSaved={(t) => {
            setEditing(false);
            update(t);
          }}
        />
      )}
      <ConfirmDialog
        open={confirm}
        title={teacher.archivedAt ? 'Restaurer l’enseignant' : 'Archiver l’enseignant'}
        message={
          teacher.archivedAt
            ? 'L’enseignant pourra de nouveau recevoir des affectations.'
            : 'L’enseignant n’apparaîtra plus dans les listes de choix. Son historique (affectations, heures, vacations) est conservé.'
        }
        confirmLabel={teacher.archivedAt ? 'Restaurer' : 'Archiver'}
        loading={busy}
        error={error && <Alert tone="error">{error.message}</Alert>}
        onConfirm={() => void toggleArchive()}
        onClose={() => setConfirm(false)}
      />
    </Card>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-1 text-sm text-navy">
        {children || <span className="text-muted">—</span>}
      </dd>
    </div>
  );
}

function Profile({
  teacher,
  update,
}: {
  teacher: TeacherDetailDto;
  update: (t: TeacherDetailDto) => void;
}) {
  const canManage = useCan('teachers.teacher.manage');
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!removing) return;
    setBusy(true);
    const result = await apiFetch<TeacherDetailDto>(
      `/teachers/${teacher.id}/documents/${removing}`,
      { method: 'DELETE' },
    );
    setBusy(false);
    if (result.ok) {
      toast.success('Pièce retirée.');
      update(result.data);
    } else toast.error(result.error.message);
    setRemoving(null);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Profil">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Info label="E-mail">{teacher.email}</Info>
          <Info label="Téléphone">{teacher.phone}</Info>
          <Info label="Spécialités">{teacher.specialties.join(', ')}</Info>
          <Info label="Diplôme le plus élevé">{teacher.highestDegree}</Info>
          <Info label="Expérience">
            {teacher.experienceYears !== null ? `${teacher.experienceYears} an(s)` : null}
          </Info>
          <Info label="Sexe">
            {teacher.sex === 'F' ? 'Femme' : teacher.sex === 'M' ? 'Homme' : null}
          </Info>
        </dl>
        {teacher.notes && <p className="mt-4 text-sm whitespace-pre-line">{teacher.notes}</p>}
      </Card>
      <Card
        title="Diplômes et pièces"
        actions={
          canManage && (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <FileUp className="size-4" />
              Ajouter une pièce
            </Button>
          )
        }
      >
        {teacher.documents.length === 0 ? (
          <EmptyState title="Aucune pièce">
            Diplômes, CV, pièce d’identité, contrat signé.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {teacher.documents.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="text-sm font-medium text-navy">{d.label}</p>
                  <p className="text-xs text-muted">
                    {TEACHER_DOCUMENT_KIND_LABELS[d.kind]} · <DateDisplay value={d.createdAt} />
                  </p>
                </div>
                <div className="flex gap-1">
                  <IconAction
                    label={`Ouvrir ${d.label}`}
                    onClick={() =>
                      window.open(
                        `/api/v1/teachers/${teacher.id}/documents/${d.id}/file`,
                        '_blank',
                        'noopener',
                      )
                    }
                  >
                    <ExternalLink className="size-4" />
                  </IconAction>
                  {canManage && (
                    <IconAction
                      label={`Retirer ${d.label}`}
                      danger
                      onClick={() => setRemoving(d.id)}
                    >
                      <Trash2 className="size-4" />
                    </IconAction>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {adding && (
        <DocumentDialog
          teacherId={teacher.id}
          onClose={() => setAdding(false)}
          onSaved={(t) => {
            setAdding(false);
            update(t);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        title="Retirer la pièce"
        message="La pièce ne sera plus visible dans la fiche."
        confirmLabel="Retirer"
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}

function DocumentDialog({
  teacherId,
  onClose,
  onSaved,
}: {
  teacherId: string;
  onClose: () => void;
  onSaved: (t: TeacherDetailDto) => void;
}) {
  const toast = useToast();
  const [kind, setKind] = useState<TeacherDocumentKind>('diploma');
  const [label, setLabel] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!file) {
      setError({ status: 400, code: 'FILE_REQUIRED', message: 'Choisissez un fichier.' });
      return;
    }
    const form = new FormData();
    form.set('kind', kind);
    form.set('label', label);
    form.set('file', file);
    setBusy(true);
    const result = await apiForm<TeacherDetailDto>(`/teachers/${teacherId}/documents`, form);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Pièce ajoutée.');
    onSaved(result.data);
  }

  return (
    <Dialog open onClose={onClose} title="Ajouter une pièce">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SelectField
          label="Type *"
          value={kind}
          onChange={(e) => setKind(e.target.value as TeacherDocumentKind)}
        >
          {TEACHER_DOCUMENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {TEACHER_DOCUMENT_KIND_LABELS[k]}
            </option>
          ))}
        </SelectField>
        <Field
          label="Libellé *"
          placeholder="Doctorat en médecine (2012)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          error={fieldError(error, 'label')}
        />
        <Field
          label="Fichier * (PDF, JPEG, PNG, 10 Mo au plus)"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Ajouter
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ─── Contrats ──────────────────────────────────────────────────────────────────

function Contracts({ teacher }: { teacher: TeacherDetailDto }) {
  const { data, error, loading, reload } = useApi<TeacherContractDto[]>(
    `/teachers/${teacher.id}/contracts`,
  );
  const canManage = useCan('teachers.contract.manage');
  const toast = useToast();
  const [editing, setEditing] = useState<TeacherContractDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<TeacherContractDto | null>(null);
  const [deleteError, setDeleteError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    const result = await apiFetch(`/teachers/${teacher.id}/contracts/${deleting.id}`, {
      method: 'DELETE',
    });
    setBusy(false);
    if (!result.ok) {
      setDeleteError(result.error);
      return;
    }
    toast.success('Contrat supprimé.');
    setDeleting(null);
    reload();
  }

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  return (
    <Card
      title="Contrats"
      description="Le taux horaire (FCFA) sert au calcul des vacations ; le service annuel dû d’un permanent détermine ses heures complémentaires."
      actions={
        canManage && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Nouveau contrat
          </Button>
        )
      }
    >
      {!data?.length ? (
        <EmptyState title="Aucun contrat">
          Sans contrat en vigueur, les heures de l’enseignant ne peuvent pas être payées.
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Type</Th>
              <Th>Période</Th>
              <Th className="text-right">Taux horaire</Th>
              <Th className="text-right">Service annuel</Th>
              <Th>Référence</Th>
              <Th />
            </Tr>
          </THead>
          <tbody>
            {data.map((c) => (
              <Tr key={c.id}>
                <Td>
                  <span className="font-medium text-navy">
                    {TEACHER_CONTRACT_TYPE_LABELS[c.type]}
                  </span>
                  {c.active && (
                    <span className="ml-2">
                      <Badge tone="success">En vigueur</Badge>
                    </span>
                  )}
                </Td>
                <Td>
                  <DateDisplay value={c.startDate} /> →{' '}
                  {c.endDate ? <DateDisplay value={c.endDate} /> : 'sans terme'}
                </Td>
                <Td className="text-right">
                  {c.hourlyRate !== null ? <MoneyDisplay amount={c.hourlyRate} /> : '—'}
                </Td>
                <Td className="text-right tabular-nums">
                  {c.annualHours !== null ? `${c.annualHours} h` : '—'}
                </Td>
                <Td>{c.reference ?? '—'}</Td>
                <Td className="text-right">
                  {canManage && (
                    <div className="flex justify-end gap-1">
                      <IconAction label="Modifier le contrat" onClick={() => setEditing(c)}>
                        <Pencil className="size-4" />
                      </IconAction>
                      <IconAction
                        label="Supprimer le contrat"
                        danger
                        onClick={() => {
                          setDeleteError(null);
                          setDeleting(c);
                        }}
                      >
                        <Trash2 className="size-4" />
                      </IconAction>
                    </div>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && (
        <ContractDialog
          teacherId={teacher.id}
          contract={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Supprimer le contrat"
        message="À réserver à un contrat saisi par erreur. Un contrat qui couvre des heures validées ne peut pas être supprimé : modifiez sa date de fin."
        confirmLabel="Supprimer"
        danger
        loading={busy}
        error={deleteError && <Alert tone="error">{deleteError.message}</Alert>}
        onConfirm={() => void remove()}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}

function ContractDialog({
  teacherId,
  contract,
  onClose,
  onSaved,
}: {
  teacherId: string;
  contract?: TeacherContractDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [type, setType] = useState<TeacherContractType>(contract?.type ?? 'adjunct');
  const [startDate, setStartDate] = useState(contract?.startDate ?? '');
  const [endDate, setEndDate] = useState(contract?.endDate ?? '');
  const [hourlyRate, setHourlyRate] = useState(contract?.hourlyRate?.toString() ?? '');
  const [annualHours, setAnnualHours] = useState(contract?.annualHours?.toString() ?? '');
  const [reference, setReference] = useState(contract?.reference ?? '');
  const [notes, setNotes] = useState(contract?.notes ?? '');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const body = {
      type,
      startDate,
      endDate: endDate || null,
      hourlyRate: hourlyRate === '' ? null : Number(hourlyRate),
      annualHours: annualHours === '' ? null : Number(annualHours),
      reference,
      notes,
    };
    const result = contract
      ? await apiFetch(`/teachers/${teacherId}/contracts/${contract.id}`, { method: 'PUT', body })
      : await apiFetch(`/teachers/${teacherId}/contracts`, { body });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Contrat enregistré.');
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title={contract ? 'Modifier le contrat' : 'Nouveau contrat'}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SelectField
          label="Type *"
          value={type}
          onChange={(e) => setType(e.target.value as TeacherContractType)}
        >
          {TEACHER_CONTRACT_TYPES.map((t) => (
            <option key={t} value={t}>
              {TEACHER_CONTRACT_TYPE_LABELS[t]}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Début *"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            error={fieldError(error, 'startDate')}
          />
          <Field
            label="Fin"
            type="date"
            hint="Vide : sans terme."
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            error={fieldError(error, 'endDate')}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={
              type === 'adjunct'
                ? 'Taux horaire (FCFA) *'
                : 'Taux des heures complémentaires (FCFA)'
            }
            type="number"
            min={0}
            step={1}
            value={hourlyRate}
            onChange={(e) => setHourlyRate(e.target.value)}
            error={fieldError(error, 'hourlyRate')}
          />
          {type !== 'adjunct' && (
            <Field
              label="Service annuel dû (heures)"
              type="number"
              min={0}
              value={annualHours}
              onChange={(e) => setAnnualHours(e.target.value)}
              error={fieldError(error, 'annualHours')}
            />
          )}
        </div>
        <Field
          label="Référence"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          error={fieldError(error, 'reference')}
        />
        <TextArea label="Notes" value={notes} onChange={setNotes} rows={2} />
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

// ─── Disponibilités ────────────────────────────────────────────────────────────

type Slot = { weekday: number; start: string; end: string };

function Availability({ teacher }: { teacher: TeacherDetailDto }) {
  const { data, error, loading, reload, mutate } = useApi<TeacherAvailabilityDto>(
    `/teachers/${teacher.id}/availability`,
  );
  const canUpdate = useCan('teachers.availability.update');
  const toast = useToast();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const current = slots ?? data.slots.map(({ weekday, start, end }) => ({ weekday, start, end }));
  const change = (i: number, patch: Partial<Slot>) =>
    setSlots(current.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  async function save() {
    setBusy(true);
    setSaveError(null);
    const result = await apiFetch<TeacherAvailabilityDto>(`/teachers/${teacher.id}/availability`, {
      method: 'PUT',
      body: { slots: current },
    });
    setBusy(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    toast.success('Disponibilités enregistrées.');
    setSlots(null);
    mutate(result.data);
  }

  async function removeOff(offId: string) {
    const result = await apiFetch<TeacherAvailabilityDto>(
      `/teachers/${teacher.id}/unavailabilities/${offId}`,
      { method: 'DELETE' },
    );
    if (result.ok) {
      toast.success('Indisponibilité retirée.');
      mutate(result.data);
    } else toast.error(result.error.message);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card
        title="Disponibilités hebdomadaires"
        description="Créneaux où l’enseignant peut être programmé ; l’emploi du temps en tient compte."
      >
        {current.length === 0 && <p className="mb-3 text-sm text-muted">Aucun créneau déclaré.</p>}
        <div className="space-y-2">
          {current.map((s, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="w-36">
                <SelectField
                  label="Jour"
                  value={s.weekday}
                  disabled={!canUpdate}
                  onChange={(e) => change(i, { weekday: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {WEEKDAY_LABELS[d]}
                    </option>
                  ))}
                </SelectField>
              </div>
              <Field
                label="De"
                type="time"
                value={s.start}
                disabled={!canUpdate}
                onChange={(e) => change(i, { start: e.target.value })}
              />
              <Field
                label="À"
                type="time"
                value={s.end}
                disabled={!canUpdate}
                onChange={(e) => change(i, { end: e.target.value })}
              />
              {canUpdate && (
                <IconAction
                  label="Retirer le créneau"
                  danger
                  onClick={() => setSlots(current.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </IconAction>
              )}
            </div>
          ))}
        </div>
        {saveError && (
          <div className="mt-3">
            <Alert tone="error">{saveError.message}</Alert>
          </div>
        )}
        {canUpdate && (
          <div className="mt-4 flex justify-between">
            <Button
              variant="secondary"
              onClick={() => setSlots([...current, { weekday: 1, start: '08:00', end: '12:00' }])}
            >
              <Plus className="size-4" />
              Ajouter un créneau
            </Button>
            <Button onClick={() => void save()} loading={busy} disabled={slots === null}>
              Enregistrer
            </Button>
          </div>
        )}
      </Card>
      <Card
        title="Indisponibilités"
        description="Congé, mission, maladie : périodes où aucune séance ne doit lui être programmée."
        actions={
          canUpdate && (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <Plus className="size-4" />
              Déclarer
            </Button>
          )
        }
      >
        {data.unavailabilities.length === 0 ? (
          <EmptyState title="Aucune indisponibilité à venir" />
        ) : (
          <ul className="divide-y divide-line">
            {data.unavailabilities.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2">
                <div className="text-sm">
                  <p className="text-navy">
                    <DateDisplay value={u.startsAt} withTime /> →{' '}
                    <DateDisplay value={u.endsAt} withTime />
                  </p>
                  {u.reason && <p className="text-xs text-muted">{u.reason}</p>}
                </div>
                {canUpdate && (
                  <IconAction
                    label="Retirer l’indisponibilité"
                    danger
                    onClick={() => void removeOff(u.id)}
                  >
                    <Trash2 className="size-4" />
                  </IconAction>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {adding && (
        <UnavailabilityDialog
          teacherId={teacher.id}
          onClose={() => setAdding(false)}
          onSaved={(d) => {
            setAdding(false);
            mutate(d);
          }}
        />
      )}
    </div>
  );
}

/** « 2027-02-01T08:00 » saisi à Dakar (UTC+0, sans heure d'été) → ISO avec fuseau. */
const dakarIso = (local: string) => (local ? `${local}:00+00:00` : '');

function UnavailabilityDialog({
  teacherId,
  onClose,
  onSaved,
}: {
  teacherId: string;
  onClose: () => void;
  onSaved: (d: TeacherAvailabilityDto) => void;
}) {
  const toast = useToast();
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<TeacherAvailabilityDto>(
      `/teachers/${teacherId}/unavailabilities`,
      { body: { startsAt: dakarIso(startsAt), endsAt: dakarIso(endsAt), reason } },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Indisponibilité déclarée.');
    onSaved(result.data);
  }

  return (
    <Dialog open onClose={onClose} title="Déclarer une indisponibilité">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Du *"
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            error={fieldError(error, 'startsAt')}
          />
          <Field
            label="Au *"
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            error={fieldError(error, 'endsAt')}
          />
        </div>
        <Field
          label="Motif"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={fieldError(error, 'reason')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Déclarer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ─── Bilan horaire ─────────────────────────────────────────────────────────────

function Workload({ teacher }: { teacher: TeacherDetailDto }) {
  const { data, error, loading, reload } = useApi<TeacherWorkloadDto>(
    `/teachers/${teacher.id}/workload`,
  );
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={`Heures prévues ${data.academicYearName}`}
          value={formatHours(data.total.planned)}
          icon={<CalendarClock className="size-5" />}
          tone="navy"
        />
        <KpiCard
          label="Heures faites (validées)"
          value={formatHours(data.total.done)}
          icon={<CalendarCheck className="size-5" />}
          tone="success"
        />
        <KpiCard
          label="Restant à faire"
          value={formatHours(data.total.remaining)}
          icon={<Hourglass className="size-5" />}
          tone="primary"
        />
        <KpiCard
          label={
            data.serviceHours !== null
              ? `Complémentaires (service ${data.serviceHours} h)`
              : 'Heures complémentaires'
          }
          value={formatHours(data.overtime)}
          icon={<TrendingUp className="size-5" />}
          tone="warning"
        />
      </div>
      {data.total.pending > 0 && (
        <Alert tone="info">
          {formatHours(data.total.pending)} déclarées attendent la validation de la direction des
          études.
        </Alert>
      )}
      <AssignmentsTable teacherId={teacher.id} />
    </div>
  );
}
