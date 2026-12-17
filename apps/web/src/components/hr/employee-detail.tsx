'use client';

import { formatFcfa } from '@educore/shared';
import {
  EMPLOYEE_DOCUMENT_CATEGORIES,
  EMPLOYEE_DOCUMENT_CATEGORY_LABELS,
  EMPLOYEE_STATUSES,
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_CONTRACT_TYPES,
  EMPLOYMENT_CONTRACT_TYPE_LABELS,
  type EmployeeDetailDto,
  type EmployeeStatusKey,
  type EmploymentContractDto,
  type EmploymentContractTypeKey,
} from '@educore/validation';
import {
  CalendarOff,
  FileText,
  FolderOpen,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserX,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { TextArea } from '@/components/admissions/shared';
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
import { useModule } from '@/components/providers/me-provider';
import { EmployeeDialog, EmployeeStatusBadge, FileLink, frDate, LeaveStatusBadge } from './common';
import { LeaveDecisionDialog } from './leaves-admin';

type Detail = EmployeeDetailDto;

/** Fiche d'un employé : identité, contrats, congés, absences et dossier RH. */
export function EmployeeDetail({ id }: { id: string }) {
  const { data, error, loading, reload, mutate } = useApi<Detail>(`/hr/employees/${id}`);
  const [editing, setEditing] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const leaveOpen = useModule('hr_leave');

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const manage = data.can.manage;

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
        <div className="bg-gradient-to-r from-navy to-primary px-6 py-5 text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex size-14 items-center justify-center rounded-full bg-white/15 text-lg font-semibold ring-2 ring-white/30">
                {data.firstName.charAt(0)}
                {data.lastName.charAt(0)}
              </div>
              <div>
                <h2 className="text-xl font-semibold">
                  {data.firstName} {data.lastName}
                </h2>
                <p className="text-sm text-white/80">
                  {data.employeeNumber}
                  {data.positionTitle ? ` · ${data.positionTitle}` : ''}
                  {data.departmentName ? ` · ${data.departmentName}` : ''}
                </p>
              </div>
            </div>
            {manage && (
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Pencil className="size-4" />}
                  onClick={() => setEditing(true)}
                >
                  Modifier
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<UserX className="size-4" />}
                  onClick={() => setStatusOpen(true)}
                >
                  Changer le statut
                </Button>
              </div>
            )}
          </div>
        </div>
        <dl className="grid gap-x-6 gap-y-4 px-6 py-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Statut">
            <EmployeeStatusBadge status={data.status} />
            {data.leftOn && (
              <span className="ml-2 text-xs text-muted">
                le {frDate(data.leftOn)} — {data.leftReason}
              </span>
            )}
          </Info>
          <Info label="Embauche">{frDate(data.hireDate)}</Info>
          <Info label="Téléphone">{data.phone ?? '—'}</Info>
          <Info label="E-mail">{data.email ?? '—'}</Info>
          <Info label="Date de naissance">{frDate(data.birthDate)}</Info>
          <Info label="Pièce d’identité">{data.nationalId ?? '—'}</Info>
          <Info label="Compte EDUCORE">{data.userEmail ?? 'Aucun'}</Info>
          <Info label="Fiche enseignant">{data.teacherName ?? 'Aucune'}</Info>
          {data.address && <Info label="Adresse">{data.address}</Info>}
          {data.emergencyContact && <Info label="En cas d’urgence">{data.emergencyContact}</Info>}
          {data.notes && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Info label="Notes internes">
                <span className="whitespace-pre-line">{data.notes}</span>
              </Info>
            </div>
          )}
        </dl>
      </section>

      <Contracts employee={data} onChange={mutate} />
      {leaveOpen && <Leaves employee={data} onChange={reload} />}
      <div className="grid gap-6 xl:grid-cols-2">
        <Absences employee={data} onChange={mutate} />
        <Documents employee={data} onChange={mutate} />
      </div>

      {editing && (
        <EmployeeDialog
          employee={data}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            setEditing(false);
            mutate(next);
          }}
        />
      )}
      {statusOpen && (
        <StatusDialog
          employee={data}
          onClose={() => setStatusOpen(false)}
          onSaved={(next) => {
            setStatusOpen(false);
            mutate(next);
          }}
        />
      )}
    </div>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-1 text-navy">{children}</dd>
    </div>
  );
}

function StatusDialog({
  employee,
  onClose,
  onSaved,
}: {
  employee: Detail;
  onClose: () => void;
  onSaved: (d: Detail) => void;
}) {
  const [status, setStatus] = useState<EmployeeStatusKey>(
    employee.status === 'active' ? 'left' : 'active',
  );
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await apiFetch<Detail>(`/hr/employees/${employee.id}/status`, {
      body: { status, reason, ...(status === 'left' ? { date } : {}) },
    });
    setSaving(false);
    if (result.ok) onSaved(result.data);
    else setError(result.error);
  }

  return (
    <Dialog open onClose={onClose} title="Changer le statut">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <SelectField
          label="Nouveau statut"
          value={status}
          onChange={(e) => setStatus(e.target.value as EmployeeStatusKey)}
        >
          {EMPLOYEE_STATUSES.filter((s) => s !== employee.status).map((s) => (
            <option key={s} value={s}>
              {EMPLOYEE_STATUS_LABELS[s]}
            </option>
          ))}
        </SelectField>
        {status === 'left' && (
          <Field
            label="Date de sortie"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            error={fieldError(error, 'date')}
          />
        )}
        <TextArea
          label="Motif"
          rows={3}
          value={reason}
          onChange={setReason}
          error={fieldError(error, 'reason')}
        />
        <p className="text-xs text-muted">La fiche, les contrats et l’historique sont conservés.</p>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ─── Contrats ───

function Contracts({ employee, onChange }: { employee: Detail; onChange: (d: Detail) => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState<EmploymentContractDto | 'new' | null>(null);
  const [removing, setRemoving] = useState<EmploymentContractDto | null>(null);
  const [busy, setBusy] = useState(false);
  const manage = employee.can.manage;
  const base = `/hr/employees/${employee.id}/contracts`;

  async function upload(contract: EmploymentContractDto, file: File) {
    const form = new FormData();
    form.append('file', file);
    const result = await apiForm<Detail>(`${base}/${contract.id}/file`, form);
    if (result.ok) {
      onChange(result.data);
      toast.success('Contrat signé enregistré.');
    } else toast.error(result.error.message);
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    const result = await apiFetch<Detail>(`${base}/${removing.id}`, { method: 'DELETE' });
    setBusy(false);
    if (result.ok) {
      onChange(result.data);
      setRemoving(null);
    } else toast.error(result.error.message);
  }

  return (
    <Card
      title="Contrats"
      description={
        employee.can.payroll
          ? 'Le salaire brut sert à préparer les rémunérations du mois.'
          : 'Les salaires ne sont visibles qu’avec le droit sur les rémunérations.'
      }
      actions={
        manage ? (
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Ajouter un contrat
          </Button>
        ) : undefined
      }
    >
      {employee.contracts.length === 0 ? (
        <EmptyState title="Aucun contrat" icon={<FileText className="size-5" />}>
          Enregistrez le contrat de travail ou la convention de l’employé.
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Type</Th>
              <Th>Période</Th>
              {employee.can.payroll && <Th align="right">Salaire brut</Th>}
              <Th>Horaire</Th>
              <Th>Document</Th>
              {manage && <Th align="right">Actions</Th>}
            </tr>
          </THead>
          <tbody>
            {employee.contracts.map((c) => (
              <Tr key={c.id}>
                <Td>
                  <span className="font-medium text-navy">
                    {EMPLOYMENT_CONTRACT_TYPE_LABELS[c.type]}
                  </span>
                  {c.current && (
                    <span className="ml-2">
                      <Badge tone="success">En cours</Badge>
                    </span>
                  )}
                  {c.reference && <p className="text-xs text-muted">Réf. {c.reference}</p>}
                </Td>
                <Td className="whitespace-nowrap">
                  {frDate(c.startDate)} → {c.endDate ? frDate(c.endDate) : 'sans terme'}
                </Td>
                {employee.can.payroll && (
                  <Td align="right" className="tabular-nums">
                    {c.grossSalary !== null ? formatFcfa(c.grossSalary) : '—'}
                  </Td>
                )}
                <Td>{c.weeklyHours ? `${c.weeklyHours} h / semaine` : '—'}</Td>
                <Td>
                  {c.hasFile ? (
                    <FileLink href={`${base}/${c.id}/file`}>Voir le contrat signé</FileLink>
                  ) : manage ? (
                    <UploadButton label="Joindre" onFile={(f) => void upload(c, f)} />
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </Td>
                {manage && (
                  <Td align="right" className="whitespace-nowrap">
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() => setEditing(c)}
                      aria-label="Modifier le contrat"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() => setRemoving(c)}
                      aria-label="Retirer le contrat"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && (
        <ContractDialog
          employee={employee}
          contract={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(d) => {
            setEditing(null);
            onChange(d);
          }}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        title="Retirer ce contrat ?"
        message="Le contrat est retiré de la fiche ; il reste dans le journal d’audit."
        confirmLabel="Retirer"
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onClose={() => setRemoving(null)}
      />
    </Card>
  );
}

function UploadButton({ label, onFile }: { label: string; onFile: (file: File) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-primary hover:underline">
      <Upload className="size-4" aria-hidden />
      {label}
      <input
        type="file"
        accept=".pdf,image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = '';
        }}
      />
    </label>
  );
}

function ContractDialog({
  employee,
  contract,
  onClose,
  onSaved,
}: {
  employee: Detail;
  contract: EmploymentContractDto | null;
  onClose: () => void;
  onSaved: (d: Detail) => void;
}) {
  const [form, setForm] = useState({
    type: (contract?.type ?? 'permanent') as EmploymentContractTypeKey,
    startDate: contract?.startDate ?? employee.hireDate,
    endDate: contract?.endDate ?? '',
    grossSalary: contract?.grossSalary?.toString() ?? '',
    weeklyHours: contract?.weeklyHours?.toString() ?? '',
    reference: contract?.reference ?? '',
    notes: contract?.notes ?? '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const base = `/hr/employees/${employee.id}/contracts`;
    const result = await apiFetch<Detail>(contract ? `${base}/${contract.id}` : base, {
      method: contract ? 'PUT' : 'POST',
      body: {
        type: form.type,
        startDate: form.startDate,
        endDate: form.endDate || null,
        grossSalary: form.grossSalary ? Number(form.grossSalary.replace(/\s/g, '')) : null,
        weeklyHours: form.weeklyHours ? Number(form.weeklyHours) : null,
        reference: form.reference.trim() || null,
        notes: form.notes.trim() || null,
      },
    });
    setSaving(false);
    if (result.ok) onSaved(result.data);
    else setError(result.error);
  }

  return (
    <Dialog open onClose={onClose} title={contract ? 'Modifier le contrat' : 'Nouveau contrat'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Type" value={form.type} onChange={(e) => set('type')(e.target.value)}>
            {EMPLOYMENT_CONTRACT_TYPES.map((t) => (
              <option key={t} value={t}>
                {EMPLOYMENT_CONTRACT_TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
          <Field
            label="Référence"
            value={form.reference}
            onChange={(e) => set('reference')(e.target.value)}
          />
          <Field
            label="Début"
            type="date"
            value={form.startDate}
            onChange={(e) => set('startDate')(e.target.value)}
            error={fieldError(error, 'startDate')}
          />
          <Field
            label="Fin"
            type="date"
            value={form.endDate}
            onChange={(e) => set('endDate')(e.target.value)}
            hint={form.type === 'fixed_term' ? 'Obligatoire pour un CDD.' : 'Vide : sans terme.'}
            error={fieldError(error, 'endDate')}
          />
          {employee.can.payroll && (
            <Field
              label="Salaire brut mensuel (FCFA)"
              inputMode="numeric"
              value={form.grossSalary}
              onChange={(e) => set('grossSalary')(e.target.value.replace(/[^\d\s]/g, ''))}
              error={fieldError(error, 'grossSalary')}
            />
          )}
          <Field
            label="Heures par semaine"
            inputMode="numeric"
            value={form.weeklyHours}
            onChange={(e) => set('weeklyHours')(e.target.value.replace(/\D/g, ''))}
            error={fieldError(error, 'weeklyHours')}
          />
        </div>
        <TextArea label="Notes" rows={2} value={form.notes} onChange={set('notes')} />
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ─── Congés ───

function Leaves({ employee, onChange }: { employee: Detail; onChange: () => void }) {
  const [deciding, setDeciding] = useState<Detail['leaves'][number] | null>(null);
  return (
    <Card title="Congés" description={`Soldes ${new Date().getFullYear()}, en jours ouvrés.`}>
      {employee.balances.length > 0 && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {employee.balances.map((b) => (
            <div
              key={b.leaveTypeId}
              className="rounded-lg border border-line bg-surface/60 px-4 py-3"
            >
              <p className="text-xs font-medium text-muted">{b.leaveTypeName}</p>
              <p className="mt-1 text-lg font-semibold text-navy tabular-nums">
                {b.remaining === null ? `${b.taken} j pris` : `${b.remaining} j`}
              </p>
              {b.remaining !== null && (
                <p className="text-xs text-muted">
                  sur {b.entitlement} · {b.taken} pris
                  {b.pending ? ` · ${b.pending} en attente` : ''}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      {employee.leaves.length === 0 ? (
        <EmptyState title="Aucune demande de congé" icon={<CalendarOff className="size-5" />}>
          {employee.userId
            ? 'L’employé demande ses congés depuis « Mes congés ».'
            : 'Reliez un compte EDUCORE à la fiche pour que l’employé demande ses congés.'}
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Type</Th>
              <Th>Période</Th>
              <Th align="right">Jours</Th>
              <Th>Statut</Th>
              <Th />
            </tr>
          </THead>
          <tbody>
            {employee.leaves.map((l) => (
              <Tr key={l.id}>
                <Td className="font-medium text-navy">{l.leaveTypeName}</Td>
                <Td className="whitespace-nowrap">
                  {frDate(l.startDate)} → {frDate(l.endDate)}
                </Td>
                <Td align="right" className="tabular-nums">
                  {l.days}
                </Td>
                <Td>
                  <LeaveStatusBadge status={l.status} />
                  {l.decidedBy && <p className="mt-0.5 text-xs text-muted">par {l.decidedBy}</p>}
                </Td>
                <Td align="right">
                  {l.can.decide && (
                    <Button size="sm" variant="secondary" onClick={() => setDeciding(l)}>
                      Décider
                    </Button>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {deciding && (
        <LeaveDecisionDialog
          leave={deciding}
          onClose={() => setDeciding(null)}
          onDone={() => {
            setDeciding(null);
            onChange();
          }}
        />
      )}
    </Card>
  );
}

// ─── Absences ───

function Absences({ employee, onChange }: { employee: Detail; onChange: (d: Detail) => void }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const base = `/hr/employees/${employee.id}/absences`;

  async function remove(id: string) {
    const result = await apiFetch<Detail>(`${base}/${id}`, { method: 'DELETE' });
    if (result.ok) onChange(result.data);
    else toast.error(result.error.message);
  }

  return (
    <Card
      title="Absences"
      description="Absences hors congés (maladie courte, retard, absence injustifiée…)."
      actions={
        employee.can.manage ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus className="size-4" />}
            onClick={() => setAdding(true)}
          >
            Saisir
          </Button>
        ) : undefined
      }
    >
      {employee.absences.length === 0 ? (
        <p className="text-sm text-muted">Aucune absence enregistrée.</p>
      ) : (
        <ul className="divide-y divide-line">
          {employee.absences.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium text-navy">
                  {a.startDate === a.endDate
                    ? frDate(a.startDate)
                    : `${frDate(a.startDate)} → ${frDate(a.endDate)}`}
                  <span className="ml-2">
                    <Badge tone={a.justified ? 'success' : 'danger'}>
                      {a.justified ? 'Justifiée' : 'Non justifiée'}
                    </Badge>
                  </span>
                </p>
                <p className="text-muted">{a.reason}</p>
                {a.hasFile && <FileLink href={`${base}/${a.id}/file`}>Justificatif</FileLink>}
              </div>
              {employee.can.manage && (
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => void remove(a.id)}
                  aria-label="Retirer l’absence"
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <AbsenceDialog
          employeeId={employee.id}
          onClose={() => setAdding(false)}
          onSaved={(d) => {
            setAdding(false);
            onChange(d);
          }}
        />
      )}
    </Card>
  );
}

function AbsenceDialog({
  employeeId,
  onClose,
  onSaved,
}: {
  employeeId: string;
  onClose: () => void;
  onSaved: (d: Detail) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    startDate: today,
    endDate: today,
    reason: '',
    justified: false,
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const data = new FormData();
    data.append('startDate', form.startDate);
    data.append('endDate', form.endDate);
    data.append('reason', form.reason);
    data.append('justified', String(form.justified));
    if (file) data.append('file', file);
    const result = await apiForm<Detail>(`/hr/employees/${employeeId}/absences`, data);
    setSaving(false);
    if (result.ok) onSaved(result.data);
    else setError(result.error);
  }

  return (
    <Dialog open onClose={onClose} title="Saisir une absence">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Du"
            type="date"
            value={form.startDate}
            onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
          />
          <Field
            label="Au"
            type="date"
            value={form.endDate}
            onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
            error={fieldError(error, 'endDate')}
          />
        </div>
        <TextArea
          label="Motif"
          rows={2}
          value={form.reason}
          onChange={(reason) => setForm((f) => ({ ...f, reason }))}
          error={fieldError(error, 'reason')}
        />
        <CheckboxField
          label="Absence justifiée"
          checked={form.justified}
          onChange={(justified) => setForm((f) => ({ ...f, justified }))}
        />
        <Field
          label="Justificatif (facultatif)"
          type="file"
          accept=".pdf,image/png,image/jpeg,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          hint="PDF ou image, 10 Mo au plus."
        />
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ─── Dossier RH ───

function Documents({ employee, onChange }: { employee: Detail; onChange: (d: Detail) => void }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const base = `/hr/employees/${employee.id}/documents`;

  async function remove(id: string) {
    const result = await apiFetch<Detail>(`${base}/${id}`, { method: 'DELETE' });
    if (result.ok) onChange(result.data);
    else toast.error(result.error.message);
  }

  return (
    <Card
      title="Dossier RH"
      description="Pièces chiffrées, visibles par les ressources humaines seulement."
      actions={
        employee.can.manage ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Upload className="size-4" />}
            onClick={() => setAdding(true)}
          >
            Ajouter une pièce
          </Button>
        ) : undefined
      }
    >
      {employee.documents.length === 0 ? (
        <EmptyState title="Dossier vide" icon={<FolderOpen className="size-5" />}>
          Pièce d’identité, diplômes, attestations…
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {employee.documents.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <div>
                <FileLink href={`${base}/${d.id}/file`}>{d.title}</FileLink>
                <p className="text-xs text-muted">
                  {EMPLOYEE_DOCUMENT_CATEGORY_LABELS[d.category]} · ajouté le {frDate(d.createdAt)}
                </p>
              </div>
              {employee.can.manage && (
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => void remove(d.id)}
                  aria-label="Retirer la pièce"
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <DocumentDialog
          employeeId={employee.id}
          onClose={() => setAdding(false)}
          onSaved={(d) => {
            setAdding(false);
            onChange(d);
          }}
        />
      )}
    </Card>
  );
}

function DocumentDialog({
  employeeId,
  onClose,
  onSaved,
}: {
  employeeId: string;
  onClose: () => void;
  onSaved: (d: Detail) => void;
}) {
  const [category, setCategory] = useState<string>('identity');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const data = new FormData();
    data.append('category', category);
    data.append('title', title);
    if (file) data.append('file', file);
    const result = await apiForm<Detail>(`/hr/employees/${employeeId}/documents`, data);
    setSaving(false);
    if (result.ok) onSaved(result.data);
    else setError(result.error);
  }

  return (
    <Dialog open onClose={onClose} title="Ajouter une pièce au dossier">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <SelectField
          label="Catégorie"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {EMPLOYEE_DOCUMENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {EMPLOYEE_DOCUMENT_CATEGORY_LABELS[c]}
            </option>
          ))}
        </SelectField>
        <Field
          label="Intitulé"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex. Carte nationale d’identité"
          error={fieldError(error, 'title')}
        />
        <Field
          label="Fichier"
          type="file"
          accept=".pdf,image/png,image/jpeg,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          hint="PDF ou image, 10 Mo au plus. Le fichier est chiffré."
        />
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Ajouter
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
