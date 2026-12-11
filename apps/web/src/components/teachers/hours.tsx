'use client';

import {
  COURSE_TYPE_LABELS,
  TEACHING_HOURS_STATUSES,
  TEACHING_HOURS_STATUS_LABELS,
  type AssignmentDto,
  type PaginatedResult,
  type TeachingHoursDto,
} from '@educore/validation';
import { CalendarCheck, Check, Plus, X } from 'lucide-react';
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
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { HoursStatusBadge, formatMinutes, todayIso } from './shared';

type Review = { decision: 'validated' | 'rejected'; rows: TeachingHoursDto[]; clear: () => void };

/**
 * Heures réalisées : déclarées par l'enseignant (ou la direction des études), puis validées ou rejetées.
 * Une heure validée est verrouillée et entre dans le bilan et les vacations.
 */
export function HoursTable({ teacherId }: { teacherId?: string }) {
  const canReview = useCan('teachers.hours.validate');
  const [status, setStatus] = useState(canReview && !teacherId ? 'pending' : '');
  const [declaring, setDeclaring] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  const columns: DataColumn<TeachingHoursDto>[] = [
    {
      key: 'date',
      header: 'Date',
      sortKey: 'sessionDate',
      render: (h) => <DateDisplay value={h.sessionDate} />,
    },
    ...(teacherId
      ? []
      : [
          {
            key: 'teacher',
            header: 'Enseignant',
            render: (h: TeachingHoursDto) => (
              <span className="font-medium text-navy">{h.teacherName}</span>
            ),
          },
        ]),
    {
      key: 'course',
      header: 'Cours',
      render: (h) => (
        <div>
          <p className="text-navy">{h.subjectName}</p>
          <p className="text-xs text-muted">
            {h.className} · {COURSE_TYPE_LABELS[h.courseType]}
            {h.source === 'schedule' ? ' · séance de l’emploi du temps' : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'minutes',
      header: 'Durée',
      sortKey: 'minutes',
      align: 'right',
      render: (h) => <span className="tabular-nums">{formatMinutes(h.minutes)}</span>,
    },
    {
      key: 'status',
      header: 'État',
      sortKey: 'status',
      render: (h) => (
        <div>
          <HoursStatusBadge status={h.status} />
          {h.reviewNote && <p className="mt-1 text-xs text-muted">{h.reviewNote}</p>}
          {h.vacationReference && (
            <p className="mt-1 text-xs text-muted">État {h.vacationReference}</p>
          )}
        </div>
      ),
    },
    {
      key: 'note',
      header: 'Note',
      render: (h) => h.note ?? <span className="text-muted">—</span>,
    },
  ];

  return (
    <>
      <DataTable<TeachingHoursDto>
        endpoint="/teaching-hours"
        columns={columns}
        params={{ teacherId, status }}
        defaultSort="-sessionDate"
        unit="déclaration(s)"
        reloadKey={reloadKey}
        selectable={canReview}
        bulkActions={(rows, clear) => {
          const pending = rows.filter((r) => r.status === 'pending');
          return (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={pending.length === 0}
                onClick={() => setReview({ decision: 'validated', rows: pending, clear })}
              >
                <Check className="size-4" />
                Valider
              </Button>
              <Button
                variant="secondary"
                disabled={pending.length === 0}
                onClick={() => setReview({ decision: 'rejected', rows: pending, clear })}
              >
                <X className="size-4" />
                Rejeter
              </Button>
            </div>
          );
        }}
        actions={
          <Button onClick={() => setDeclaring(true)}>
            <Plus className="size-4" />
            Déclarer des heures
          </Button>
        }
        filters={
          <div className="w-40">
            <SelectField label="État" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous</option>
              {TEACHING_HOURS_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {TEACHING_HOURS_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
        }
        empty={{
          icon: <CalendarCheck className="size-5" />,
          title: status === 'pending' ? 'Aucune heure à valider' : 'Aucune heure déclarée',
          description:
            'Les heures faites sont déclarées par l’enseignant (ou viendront des séances de l’emploi du temps), puis validées par la direction des études.',
        }}
      />
      {declaring && (
        <DeclareDialog
          teacherId={teacherId}
          onClose={() => setDeclaring(false)}
          onSaved={() => {
            setDeclaring(false);
            reload();
          }}
        />
      )}
      {review && (
        <ReviewDialog
          review={review}
          onClose={() => setReview(null)}
          onDone={() => {
            review.clear();
            setReview(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function ReviewDialog({
  review,
  onClose,
  onDone,
}: {
  review: Review;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const total = review.rows.reduce((s, r) => s + r.minutes, 0);
  const validating = review.decision === 'validated';

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<{ updated: number }>('/teaching-hours/review', {
      body: { ids: review.rows.map((r) => r.id), decision: review.decision, note },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(
      `${result.data.updated} déclaration(s) ${validating ? 'validée(s)' : 'rejetée(s)'}.`,
    );
    onDone();
  }

  return (
    <Dialog open onClose={onClose} title={validating ? 'Valider les heures' : 'Rejeter les heures'}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm">
          {review.rows.length} déclaration(s), {formatMinutes(total)} au total.{' '}
          {validating
            ? 'Les heures validées sont verrouillées et comptent dans le bilan et les vacations.'
            : 'Les heures rejetées ne comptent pas ; l’enseignant voit le motif.'}
        </p>
        <TextArea
          label={validating ? 'Commentaire' : 'Motif du rejet *'}
          value={note}
          onChange={setNote}
          rows={2}
          error={fieldError(error, 'note')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" variant={validating ? 'primary' : 'danger'} loading={busy}>
            {validating ? 'Valider' : 'Rejeter'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function DeclareDialog({
  teacherId,
  onClose,
  onSaved,
}: {
  teacherId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const query = new URLSearchParams({ pageSize: '100' });
  if (teacherId) query.set('teacherId', teacherId);
  const assignments =
    useApi<PaginatedResult<AssignmentDto>>(`/teaching-assignments?${query.toString()}`).data
      ?.data ?? [];
  const [assignmentId, setAssignmentId] = useState('');
  const [sessionDate, setSessionDate] = useState(todayIso());
  const [duration, setDuration] = useState('02:00');
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const [h = '0', m = '0'] = duration.split(':');
    const result = await apiFetch('/teaching-hours', {
      body: { assignmentId, sessionDate, minutes: Number(h) * 60 + Number(m), note },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Heures déclarées : elles attendent la validation.');
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Déclarer des heures faites">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SelectField
          label="Cours *"
          value={assignmentId}
          onChange={(e) => setAssignmentId(e.target.value)}
          error={fieldError(error, 'assignmentId')}
        >
          <option value="">Choisir…</option>
          {assignments.map((a) => (
            <option key={a.id} value={a.id}>
              {teacherId ? '' : `${a.teacherName} — `}
              {a.subjectName} ({COURSE_TYPE_LABELS[a.courseType]}) — {a.className}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Date *"
            type="date"
            max={todayIso()}
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value)}
            error={fieldError(error, 'sessionDate')}
          />
          <Field
            label="Durée (h:min) *"
            type="time"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            error={fieldError(error, 'minutes')}
          />
        </div>
        <Field
          label="Note"
          placeholder="Chapitre traité, séance de rattrapage…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={fieldError(error, 'note')}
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
