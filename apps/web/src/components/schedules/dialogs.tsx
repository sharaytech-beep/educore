'use client';

import {
  COURSE_TYPE_LABELS,
  type AssignmentDto,
  type PaginatedResult,
  type RoomDto,
  type ScheduleCheckDto,
  type ScheduleConflict,
  type ScheduleDto,
  type ScheduleSessionDto,
  type ScheduleWriteResultDto,
} from '@educore/validation';
import { useState, type ReactNode } from 'react';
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
import { ConflictList, WEEKDAY_LABELS, frDay, todayIso, weekdayOf } from './shared';

/**
 * Enregistrement en deux temps (PRD §10.10) : le serveur contrôle d'abord les conflits (`…/check`, sans rien écrire).
 * Bloquant → refus affiché ; avertissements → confirmation avec un motif (droit schedules.conflict.override) ;
 * le serveur refait le contrôle sous verrou au moment d'écrire.
 */
function useCheckedWrite<B extends Record<string, unknown>>(opts: {
  checkPath: string;
  writePath: string;
  method: 'POST' | 'PATCH';
  onSaved: (result: ScheduleWriteResultDto) => void;
}) {
  const canOverride = useCan('schedules.conflict.override');
  const [conflicts, setConflicts] = useState<ScheduleConflict[] | null>(null);
  const [occurrences, setOccurrences] = useState<number | null>(null);
  const [checkedKey, setCheckedKey] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(body: B) {
    setBusy(true);
    setError(null);
    const key = JSON.stringify(body);
    let found = conflicts;
    if (key !== checkedKey || found === null) {
      const check = await apiFetch<ScheduleCheckDto>(opts.checkPath, { body });
      if (!check.ok) {
        setBusy(false);
        setError(check.error);
        return;
      }
      found = check.data.conflicts;
      setConflicts(found);
      setOccurrences(check.data.occurrences);
      setCheckedKey(key);
      if (found.length > 0) {
        setBusy(false);
        return;
      }
    }
    if (found.some((c) => c.blocking)) {
      setBusy(false);
      return;
    }
    const result = await apiFetch<ScheduleWriteResultDto>(opts.writePath, {
      method: opts.method,
      body: found.length ? { ...body, overrideReason } : body,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      // Un autre enregistrement a pu passer entre le contrôle et l'écriture : nouveau contrôle au prochain envoi.
      if (result.error.code === 'SCHEDULE_CONFLICT' || result.error.code === 'SCHEDULE_WARNINGS') {
        setConflicts(null);
        setCheckedKey('');
      }
      return;
    }
    opts.onSaved(result.data);
  }

  const blocking = conflicts?.some((c) => c.blocking) ?? false;
  const warnings = (conflicts?.length ?? 0) > 0 && !blocking;

  function review(current: B) {
    const stale = JSON.stringify(current) !== checkedKey;
    return (
      <>
        {conflicts && conflicts.length > 0 && !stale && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-navy">
              {blocking
                ? 'Enregistrement impossible : corrigez les conflits bloquants.'
                : canOverride
                  ? 'Des avertissements demandent confirmation.'
                  : 'Des avertissements empêchent l’enregistrement ; une personne habilitée peut les forcer.'}
            </p>
            <ConflictList conflicts={conflicts} />
            {warnings && canOverride && (
              <TextArea
                label="Motif pour forcer *"
                value={overrideReason}
                onChange={setOverrideReason}
                rows={2}
                hint="Le motif est enregistré avec la séance et dans le journal d’audit."
                error={fieldError(error, 'overrideReason')}
              />
            )}
          </div>
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      </>
    );
  }

  function submitLabel(current: B, base: string): string {
    if (JSON.stringify(current) !== checkedKey || !conflicts?.length) return base;
    return warnings ? 'Forcer et enregistrer' : base;
  }

  function submitDisabled(current: B): boolean {
    if (JSON.stringify(current) !== checkedKey || !conflicts?.length) return false;
    if (blocking) return true;
    return !canOverride || overrideReason.trim() === '';
  }

  return { submit, review, submitLabel, submitDisabled, busy, error, occurrences, checkedKey };
}

function useRooms() {
  return useApi<PaginatedResult<RoomDto>>('/rooms?pageSize=100&sort=name').data?.data ?? [];
}

function useAssignments(classId: string | undefined) {
  return (
    useApi<PaginatedResult<AssignmentDto>>(
      classId ? `/teaching-assignments?classId=${classId}&pageSize=100` : null,
    ).data?.data ?? []
  );
}

function useSchedules() {
  return useApi<PaginatedResult<ScheduleDto>>('/schedules?pageSize=100&sort=name').data?.data ?? [];
}

function assignmentLabel(a: AssignmentDto): string {
  return `${a.subjectName} (${COURSE_TYPE_LABELS[a.courseType]}) — ${a.teacherName}`;
}

function RoomSelect({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const rooms = useRooms();
  return (
    <SelectField
      label="Salle"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={error}
    >
      <option value="">Sans salle</option>
      {rooms
        .filter((r) => !r.archivedAt)
        .map((r) => (
          <option key={r.id} value={r.id}>
            {r.name} — {r.campusName}
            {r.capacity ? ` (${r.capacity} places)` : ''}
          </option>
        ))}
    </SelectField>
  );
}

function ScheduleSelect({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const schedules = useSchedules();
  return (
    <SelectField
      label="Emploi du temps (classe) *"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={error}
      hint={
        schedules.length === 0
          ? 'Créez d’abord l’emploi du temps de la classe (onglet « Par classe »).'
          : undefined
      }
    >
      <option value="">Choisir…</option>
      {schedules.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </SelectField>
  );
}

function Actions({
  onClose,
  busy,
  label,
  disabled,
}: {
  onClose: () => void;
  busy: boolean;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
        Annuler
      </Button>
      <Button type="submit" loading={busy} disabled={disabled}>
        {label}
      </Button>
    </div>
  );
}

// ─── Série hebdomadaire ────────────────────────────────────────────────────────

export function SeriesDialog({
  initialScheduleId,
  onClose,
  onSaved,
}: {
  initialScheduleId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const schedules = useSchedules();
  const [scheduleId, setScheduleId] = useState(initialScheduleId ?? '');
  const schedule = schedules.find((s) => s.id === scheduleId);
  const assignments = useAssignments(schedule?.classId);
  const [assignmentId, setAssignmentId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [weekday, setWeekday] = useState('1');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('10:00');
  const [interval, setEvery] = useState('1');
  const [fromDate, setFromDate] = useState('');
  const [untilDate, setUntilDate] = useState('');

  const body = {
    assignmentId,
    roomId: roomId || null,
    weekday: Number(weekday),
    startTime,
    endTime,
    interval: Number(interval),
    ...(fromDate ? { fromDate } : {}),
    ...(untilDate ? { untilDate } : {}),
  };
  const flow = useCheckedWrite<typeof body>({
    checkPath: `/schedules/${scheduleId}/series/check`,
    writePath: `/schedules/${scheduleId}/series`,
    method: 'POST',
    onSaved: (r) => {
      toast.success(`Série créée : ${r.sessions.length} séance(s) planifiée(s).`);
      onSaved();
    },
  });

  return (
    <Dialog open onClose={onClose} title="Nouvelle série de cours" wide>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (scheduleId) void flow.submit(body);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <ScheduleSelect
            value={scheduleId}
            onChange={(v) => {
              setScheduleId(v);
              setAssignmentId('');
            }}
          />
          <SelectField
            label="Cours (affectation) *"
            value={assignmentId}
            onChange={(e) => setAssignmentId(e.target.value)}
            disabled={!schedule}
            error={fieldError(flow.error, 'assignmentId')}
            hint={
              schedule && assignments.length === 0
                ? 'Aucune affectation pour cette classe (Enseignants › Affectations).'
                : undefined
            }
          >
            <option value="">Choisir…</option>
            {assignments
              .filter((a) => !a.endedAt)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {assignmentLabel(a)}
                </option>
              ))}
          </SelectField>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <SelectField
            label="Jour *"
            value={weekday}
            onChange={(e) => setWeekday(e.target.value)}
            error={fieldError(flow.error, 'weekday')}
          >
            {WEEKDAY_LABELS.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </SelectField>
          <Field
            label="Début *"
            type="time"
            step={300}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            error={fieldError(flow.error, 'startTime')}
          />
          <Field
            label="Fin *"
            type="time"
            step={300}
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            error={fieldError(flow.error, 'endTime')}
          />
          <SelectField
            label="Fréquence"
            value={interval}
            onChange={(e) => setEvery(e.target.value)}
          >
            <option value="1">Chaque semaine</option>
            <option value="2">Une semaine sur deux</option>
            <option value="3">Toutes les 3 semaines</option>
            <option value="4">Toutes les 4 semaines</option>
          </SelectField>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <RoomSelect
            value={roomId}
            onChange={setRoomId}
            error={fieldError(flow.error, 'roomId')}
          />
          <Field
            label="À partir du"
            type="date"
            value={fromDate}
            min={schedule?.startDate}
            max={schedule?.endDate}
            onChange={(e) => setFromDate(e.target.value)}
            hint={schedule ? 'Vide : début de l’emploi du temps.' : undefined}
            error={fieldError(flow.error, 'fromDate')}
          />
          <Field
            label="Jusqu’au"
            type="date"
            value={untilDate}
            min={schedule?.startDate}
            max={schedule?.endDate}
            onChange={(e) => setUntilDate(e.target.value)}
            hint={schedule ? 'Vide : fin de l’emploi du temps.' : undefined}
            error={fieldError(flow.error, 'untilDate')}
          />
        </div>
        {flow.occurrences !== null && flow.checkedKey === JSON.stringify(body) && (
          <p className="text-sm text-muted">{flow.occurrences} séance(s) seront planifiées.</p>
        )}
        {flow.review(body)}
        <Actions
          onClose={onClose}
          busy={flow.busy}
          label={flow.submitLabel(body, 'Vérifier et créer')}
          disabled={!scheduleId || flow.submitDisabled(body)}
        />
      </form>
    </Dialog>
  );
}

// ─── Séance ponctuelle ─────────────────────────────────────────────────────────

export function OneOffSessionDialog({
  initialScheduleId,
  initialDate,
  onClose,
  onSaved,
}: {
  initialScheduleId?: string;
  initialDate?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const schedules = useSchedules();
  const [scheduleId, setScheduleId] = useState(initialScheduleId ?? '');
  const schedule = schedules.find((s) => s.id === scheduleId);
  const assignments = useAssignments(schedule?.classId);
  const [assignmentId, setAssignmentId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [date, setDate] = useState(initialDate ?? todayIso());
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('10:00');
  const [topic, setTopic] = useState('');

  const body = { assignmentId, roomId: roomId || null, date, startTime, endTime, topic };
  const flow = useCheckedWrite<typeof body>({
    checkPath: `/schedules/${scheduleId}/sessions/check`,
    writePath: `/schedules/${scheduleId}/sessions`,
    method: 'POST',
    onSaved: () => {
      toast.success('Séance planifiée.');
      onSaved();
    },
  });

  return (
    <Dialog open onClose={onClose} title="Séance ponctuelle" wide>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (scheduleId) void flow.submit(body);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <ScheduleSelect
            value={scheduleId}
            onChange={(v) => {
              setScheduleId(v);
              setAssignmentId('');
            }}
          />
          <SelectField
            label="Cours (affectation) *"
            value={assignmentId}
            onChange={(e) => setAssignmentId(e.target.value)}
            disabled={!schedule}
            error={fieldError(flow.error, 'assignmentId')}
          >
            <option value="">Choisir…</option>
            {assignments
              .filter((a) => !a.endedAt)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {assignmentLabel(a)}
                </option>
              ))}
          </SelectField>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field
            label="Date *"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            error={fieldError(flow.error, 'date')}
          />
          <Field
            label="Début *"
            type="time"
            step={300}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            error={fieldError(flow.error, 'startTime')}
          />
          <Field
            label="Fin *"
            type="time"
            step={300}
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            error={fieldError(flow.error, 'endTime')}
          />
          <RoomSelect
            value={roomId}
            onChange={setRoomId}
            error={fieldError(flow.error, 'roomId')}
          />
        </div>
        <Field
          label="Objet"
          placeholder="Rattrapage, séance de révision…"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          error={fieldError(flow.error, 'topic')}
        />
        {flow.review(body)}
        <Actions
          onClose={onClose}
          busy={flow.busy}
          label={flow.submitLabel(body, 'Vérifier et planifier')}
          disabled={!scheduleId || flow.submitDisabled(body)}
        />
      </form>
    </Dialog>
  );
}

// ─── Déplacement, changement de salle, remplacement ────────────────────────────

export function MoveSessionDialog({
  session,
  proposal,
  onClose,
  onSaved,
}: {
  session: ScheduleSessionDto;
  /** Proposition issue d'un glisser-déposer dans le calendrier. */
  proposal?: { date: string; startTime: string; endTime: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const replacements = useAssignments(session.classId).filter(
    (a) => !a.endedAt && a.subjectId === session.subjectId,
  );
  const [date, setDate] = useState(proposal?.date ?? session.date);
  const [startTime, setStartTime] = useState(proposal?.startTime ?? session.startTime);
  const [endTime, setEndTime] = useState(proposal?.endTime ?? session.endTime);
  const [roomId, setRoomId] = useState(session.roomId ?? '');
  const [assignmentId, setAssignmentId] = useState(session.assignmentId);
  const [topic, setTopic] = useState(session.topic ?? '');

  const body = {
    date,
    startTime,
    endTime,
    roomId: roomId || null,
    assignmentId,
    topic,
  };
  const flow = useCheckedWrite<typeof body>({
    checkPath: `/schedule-sessions/${session.id}/check`,
    writePath: `/schedule-sessions/${session.id}`,
    method: 'PATCH',
    onSaved: () => {
      toast.success('Séance modifiée. Les personnes concernées seront prévenues.');
      onSaved();
    },
  });

  return (
    <Dialog open onClose={onClose} title={`Modifier la séance — ${session.subjectName}`} wide>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void flow.submit(body);
        }}
      >
        <p className="text-sm text-muted">
          {session.className} · actuellement le {frDay(session.date)}, {session.startTime}–
          {session.endTime}
          {session.seriesId ? ' · la séance deviendra une exception de sa série.' : '.'}
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label={`Date * (${WEEKDAY_LABELS[weekdayOf(date || session.date) - 1]})`}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            error={fieldError(flow.error, 'date')}
          />
          <Field
            label="Début *"
            type="time"
            step={300}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            error={fieldError(flow.error, 'startTime')}
          />
          <Field
            label="Fin *"
            type="time"
            step={300}
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            error={fieldError(flow.error, 'endTime')}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <RoomSelect
            value={roomId}
            onChange={setRoomId}
            error={fieldError(flow.error, 'roomId')}
          />
          <SelectField
            label="Enseignant"
            value={assignmentId}
            onChange={(e) => setAssignmentId(e.target.value)}
            error={fieldError(flow.error, 'assignmentId')}
            hint="Remplacement : un autre enseignant affecté à la même matière dans cette classe."
          >
            <option value={session.assignmentId}>{session.teacherName}</option>
            {replacements
              .filter((a) => a.id !== session.assignmentId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.teacherName} (remplacement)
                </option>
              ))}
          </SelectField>
        </div>
        <Field
          label="Objet"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          error={fieldError(flow.error, 'topic')}
        />
        {flow.review(body)}
        <Actions
          onClose={onClose}
          busy={flow.busy}
          label={flow.submitLabel(body, 'Vérifier et enregistrer')}
          disabled={flow.submitDisabled(body)}
        />
      </form>
    </Dialog>
  );
}

// ─── Annulation, séance faite, fin de série ────────────────────────────────────

function ReasonDialog({
  title,
  intro,
  label,
  confirmLabel,
  danger,
  extra,
  path,
  body,
  success,
  onClose,
  onSaved,
}: {
  title: string;
  intro: string;
  label: string;
  confirmLabel: string;
  danger?: boolean;
  extra?: ReactNode;
  path: string;
  body: (text: string) => Record<string, unknown>;
  success: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(path, { body: body(text) });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(success);
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title={title}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm">{intro}</p>
        {extra}
        <TextArea
          label={label}
          value={text}
          onChange={setText}
          rows={2}
          error={fieldError(error, 'reason') ?? fieldError(error, 'topic')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Retour
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function CancelSessionDialog({
  session,
  onClose,
  onSaved,
}: {
  session: ScheduleSessionDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <ReasonDialog
      title="Annuler la séance"
      intro={`${session.subjectName} — ${session.className}, le ${frDay(session.date)} de ${session.startTime} à ${session.endTime}. Une séance annulée reste visible dans l’historique et ne peut plus être modifiée.`}
      label="Motif de l’annulation *"
      confirmLabel="Annuler la séance"
      danger
      path={`/schedule-sessions/${session.id}/cancel`}
      body={(reason) => ({ reason })}
      success="Séance annulée."
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

export function CompleteSessionDialog({
  session,
  onClose,
  onSaved,
}: {
  session: ScheduleSessionDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <ReasonDialog
      title="Marquer la séance comme faite"
      intro="La durée de la séance est déclarée dans les heures de l’enseignant, « à valider » par la direction des études (module Enseignants)."
      label="Chapitre traité"
      confirmLabel="Séance faite"
      path={`/schedule-sessions/${session.id}/complete`}
      body={(topic) => ({ topic })}
      success="Séance marquée comme faite ; heures déclarées."
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

export function EndSeriesDialog({
  session,
  onClose,
  onSaved,
}: {
  session: ScheduleSessionDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [fromDate, setFromDate] = useState(session.date);
  return (
    <ReasonDialog
      title="Arrêter la série"
      intro={`Toutes les séances prévues de « ${session.subjectName} » (${session.className}) à partir de la date choisie seront annulées. Les séances faites restent inchangées.`}
      extra={
        <Field
          label="À partir du *"
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
        />
      }
      label="Motif *"
      confirmLabel="Arrêter la série"
      danger
      path={`/schedule-series/${session.seriesId}/end`}
      body={(reason) => ({ fromDate, reason })}
      success="Série arrêtée : les séances suivantes sont annulées."
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
