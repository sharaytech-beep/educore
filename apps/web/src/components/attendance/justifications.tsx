'use client';

import {
  JUSTIFICATION_STATUSES,
  JUSTIFICATION_STATUS_LABELS,
  type JustificationDto,
  type PaginatedResult,
  type StudentListItem,
} from '@educore/validation';
import { Check, FileCheck2, FileDown, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { JustificationBadge, todayIso } from './shared';

/**
 * Justificatifs d'absence : l'étudiant ou son tuteur dépose (pièce facultative), la scolarité accepte ou refuse.
 * Accepté : les absences de la période deviennent « excusées ».
 */
export function JustificationsTable({ studentId }: { studentId?: string }) {
  const toast = useToast();
  const canReview = useCan('attendance.justification.review');
  const canSubmit = useCan('attendance.justification.submit') || canReview;
  const [status, setStatus] = useState(canReview && !studentId ? 'pending' : '');
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState<JustificationDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  async function download(j: JustificationDto) {
    const result = await downloadFile(`/absence-justifications/${j.id}/file`);
    if (!result.ok) toast.error(result.error.message);
  }

  const columns: DataColumn<JustificationDto>[] = [
    ...(studentId
      ? []
      : [
          {
            key: 'student',
            header: 'Étudiant',
            render: (j: JustificationDto) => (
              <div>
                <p className="font-medium text-navy">{j.studentName}</p>
                <p className="text-xs text-muted">{j.matricule}</p>
              </div>
            ),
          },
        ]),
    {
      key: 'period',
      header: 'Période',
      render: (j) =>
        j.fromDate === j.toDate ? (
          <DateDisplay value={j.fromDate} />
        ) : (
          <span>
            <DateDisplay value={j.fromDate} /> → <DateDisplay value={j.toDate} />
          </span>
        ),
    },
    {
      key: 'reason',
      header: 'Motif',
      render: (j) => (
        <div>
          <p>{j.reason}</p>
          <p className="text-xs text-muted">
            Déposé par {j.createdByName ?? '—'} le{' '}
            {new Date(j.createdAt).toLocaleDateString('fr-FR')}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'État',
      render: (j) => (
        <div>
          <JustificationBadge status={j.status} />
          {j.status === 'approved' && (
            <p className="mt-1 text-xs text-muted">{j.excusedRecords} séance(s) excusée(s)</p>
          )}
          {j.reviewNote && <p className="mt-1 text-xs text-muted">{j.reviewNote}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (j) => (
        <div className="flex justify-end gap-1">
          {j.hasFile && (
            <Button
              size="sm"
              variant="ghost"
              aria-label="Télécharger la pièce"
              onClick={() => void download(j)}
            >
              <FileDown className="size-4" />
            </Button>
          )}
          {canReview && j.status === 'pending' && (
            <Button size="sm" variant="secondary" onClick={() => setReviewing(j)}>
              Examiner
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable<JustificationDto>
        endpoint="/absence-justifications"
        columns={columns}
        params={{ status: status || undefined, studentId }}
        unit="justificatif(s)"
        searchPlaceholder="Rechercher un étudiant…"
        reloadKey={reloadKey}
        actions={
          canSubmit ? (
            <Button onClick={() => setSubmitting(true)}>
              <Plus className="size-4" />
              Déposer un justificatif
            </Button>
          ) : undefined
        }
        filters={
          <div className="w-44">
            <SelectField label="État" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous</option>
              {JUSTIFICATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {JUSTIFICATION_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
        }
        empty={{
          icon: <FileCheck2 className="size-5" />,
          title: status === 'pending' ? 'Aucun justificatif à examiner' : 'Aucun justificatif',
          description:
            'Un certificat médical ou une convocation justifie les absences d’une période : une fois accepté, elles deviennent excusées.',
        }}
      />
      {submitting && (
        <SubmitDialog
          studentId={studentId}
          onClose={() => setSubmitting(false)}
          onSaved={() => {
            toast.success('Justificatif déposé : la scolarité va l’examiner.');
            setSubmitting(false);
            reload();
          }}
        />
      )}
      {reviewing && (
        <ReviewDialog
          justification={reviewing}
          onClose={() => setReviewing(null)}
          onDone={(j) => {
            toast.success(
              j.status === 'approved'
                ? `Justificatif accepté : ${j.excusedRecords} séance(s) excusée(s).`
                : 'Justificatif refusé.',
            );
            setReviewing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function SubmitDialog({
  studentId,
  onClose,
  onSaved,
}: {
  studentId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const students =
    useApi<PaginatedResult<StudentListItem>>(studentId ? null : '/students?pageSize=50').data
      ?.data ?? [];
  const [form, setForm] = useState({
    studentId: studentId ?? '',
    fromDate: todayIso(),
    toDate: todayIso(),
    reason: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = form.studentId || (students.length === 1 ? students[0]!.id : '');

  async function submit() {
    setBusy(true);
    setError(null);
    const data = new FormData();
    data.set('studentId', chosen);
    data.set('fromDate', form.fromDate);
    data.set('toDate', form.toDate);
    data.set('reason', form.reason);
    if (file) data.set('file', file);
    const result = await apiForm('/absence-justifications', data);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Déposer un justificatif d’absence">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {!studentId && (
          <SelectField
            label="Étudiant *"
            value={chosen}
            onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))}
            error={fieldError(error, 'studentId')}
          >
            <option value="">Choisir…</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.lastName} {s.firstName} ({s.matricule})
              </option>
            ))}
          </SelectField>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Du *"
            type="date"
            value={form.fromDate}
            onChange={(e) => setForm((f) => ({ ...f, fromDate: e.target.value }))}
            error={fieldError(error, 'fromDate')}
          />
          <Field
            label="Au *"
            type="date"
            value={form.toDate}
            onChange={(e) => setForm((f) => ({ ...f, toDate: e.target.value }))}
            error={fieldError(error, 'toDate')}
          />
        </div>
        <TextArea
          label="Motif *"
          value={form.reason}
          onChange={(reason) => setForm((f) => ({ ...f, reason }))}
          rows={2}
          error={fieldError(error, 'reason')}
        />
        <Field
          label="Pièce (PDF ou image, 10 Mo)"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          error={fieldError(error, 'file')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Déposer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ReviewDialog({
  justification: j,
  onClose,
  onDone,
}: {
  justification: JustificationDto;
  onClose: () => void;
  onDone: (j: JustificationDto) => void;
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<'approved' | 'rejected' | null>(null);

  async function decide(decision: 'approved' | 'rejected') {
    setBusy(decision);
    setError(null);
    const result = await apiFetch<JustificationDto>(`/absence-justifications/${j.id}/review`, {
      body: { decision, note },
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone(result.data);
  }

  return (
    <Dialog open onClose={onClose} title={`Justificatif — ${j.studentName}`}>
      <div className="space-y-4">
        <p className="text-sm">
          Du {new Date(`${j.fromDate}T00:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC' })}{' '}
          au {new Date(`${j.toDate}T00:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC' })} :{' '}
          {j.reason}
        </p>
        <p className="text-sm text-muted">
          Accepté, il excuse les absences de la période (corrections tracées) et marque les retards
          comme justifiés. Une décision est définitive.
        </p>
        <TextArea
          label="Commentaire (obligatoire pour un refus)"
          value={note}
          onChange={setNote}
          rows={2}
          error={fieldError(error, 'note')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button
            variant="danger"
            loading={busy === 'rejected'}
            disabled={busy !== null}
            onClick={() => void decide('rejected')}
          >
            <X className="size-4" />
            Refuser
          </Button>
          <Button
            loading={busy === 'approved'}
            disabled={busy !== null}
            onClick={() => void decide('approved')}
          >
            <Check className="size-4" />
            Accepter
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
