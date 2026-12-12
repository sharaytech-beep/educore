'use client';

import {
  INTERNSHIP_ATTENDANCE_LABELS,
  INTERNSHIP_ATTENDANCE_STATUSES,
  PARTNER_KIND_LABELS,
  type InternshipAttendanceDto,
  type InternshipAttendanceStatus,
  type InternshipDto,
} from '@educore/validation';
import { CalendarCheck, Download, FileUp, Pencil } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frDate, InternshipDialog, StatusBadge } from './common';
import { Logbook } from './logbook';

const today = () => new Date().toISOString().slice(0, 10);

/** Fiche d'un stage : informations, évaluations, soutenance, rapport, présences et carnet (extension santé). */
export function InternshipDetail({ id }: { id: string }) {
  const toast = useToast();
  const stage = useApi<InternshipDto>(`/internships/${id}`);
  const attendance = useApi<InternshipAttendanceDto[]>(`/internships/${id}/attendance`);
  const withUnits = useCan('health.facility.manage');
  const canDeclare = useCan('health.logbook.declare');
  const canReview = useCan('health.logbook.validate');
  const logbookAccess = canDeclare || canReview;
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'ongoing' | 'completed' | 'cancelled' | 'validate' | null>(
    null,
  );
  const [reason, setReason] = useState('');
  const [finalScore, setFinalScore] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  if (stage.loading && !stage.data) return <Loading />;
  if (stage.error || !stage.data)
    return (
      <LoadError message={stage.error?.message ?? 'Stage introuvable.'} onRetry={stage.reload} />
    );
  const s = stage.data;
  const can = s.can;

  async function act() {
    if (!confirm) return;
    setBusy(true);
    setError(null);
    const result =
      confirm === 'validate'
        ? await apiFetch(`/internships/${id}/validate`, {
            body: { finalScore: Number(finalScore) },
          })
        : await apiFetch(`/internships/${id}/status`, {
            body: { status: confirm, reason: confirm === 'cancelled' ? reason : undefined },
          });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast.success('Stage mis à jour.');
    setConfirm(null);
    stage.reload();
  }

  async function uploadReport(file: File) {
    const form = new FormData();
    form.set('report', file);
    const result = await apiForm(`/internships/${id}/report`, form);
    if (!result.ok) return toast.error(result.error.message);
    toast.success('Rapport déposé.');
    stage.reload();
  }

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-navy">{s.title}</h2>
              <StatusBadge status={s.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {s.student.lastName} {s.student.firstName} · {s.student.matricule}
              {s.className ? ` · ${s.className}` : ''}
            </p>
          </div>
          {can.manage && (
            <div className="flex flex-wrap gap-2">
              {(s.status === 'planned' || s.status === 'ongoing') && (
                <Button
                  variant="secondary"
                  icon={<Pencil className="size-4" />}
                  onClick={() => setEditing(true)}
                >
                  Modifier
                </Button>
              )}
              {s.status === 'planned' && (
                <Button onClick={() => setConfirm('ongoing')}>Démarrer</Button>
              )}
              {s.status === 'ongoing' && (
                <Button onClick={() => setConfirm('completed')}>Terminer</Button>
              )}
              {s.status === 'completed' && (
                <Button
                  onClick={() => {
                    setFinalScore(s.proposedScore !== null ? String(s.proposedScore) : '');
                    setConfirm('validate');
                  }}
                >
                  Valider le stage
                </Button>
              )}
              {(s.status === 'planned' || s.status === 'ongoing') && (
                <Button variant="ghost" onClick={() => setConfirm('cancelled')}>
                  Annuler
                </Button>
              )}
            </div>
          )}
        </div>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Info
            label="Lieu"
            value={`${s.organization.name} (${PARTNER_KIND_LABELS[s.organization.kind]})`}
          />
          <Info label="Service" value={s.careUnit?.name ?? '—'} />
          <Info label="Dates" value={`${frDate(s.startDate)} → ${frDate(s.endDate)}`} />
          <Info label="Encadreur" value={s.supervisor?.name ?? 'À désigner'} />
          <Info label="Tuteur enseignant" value={s.tutor?.name ?? '—'} />
          <Info label="Note finale" value={s.finalScore !== null ? `${s.finalScore} / 20` : '—'} />
          {s.cancelReason && <Info label="Motif d’annulation" value={s.cancelReason} />}
        </dl>
        {s.objectives && (
          <div className="mt-4 rounded-lg bg-surface p-4 text-sm whitespace-pre-line text-navy">
            <p className="mb-1 font-medium">Objectifs</p>
            {s.objectives}
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Evaluations stage={s} onSaved={stage.reload} />
        <Card title="Rapport et soutenance">
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              {s.hasReport ? (
                <a
                  href={`/api/v1/internships/${id}/report`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 font-medium text-primary hover:underline"
                >
                  <Download className="size-4" /> Rapport déposé le {frDate(s.reportSubmittedAt)}
                </a>
              ) : (
                <span className="text-muted">Aucun rapport déposé.</span>
              )}
              {(can.declare || can.manage) &&
                s.status !== 'validated' &&
                s.status !== 'cancelled' && (
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-1.5 font-medium text-navy hover:bg-surface">
                    <FileUp className="size-4" /> {s.hasReport ? 'Remplacer' : 'Déposer le rapport'}{' '}
                    (PDF, Word)
                    <input
                      type="file"
                      accept=".pdf,.docx"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadReport(f);
                      }}
                    />
                  </label>
                )}
            </div>
            <Defense stage={s} onSaved={stage.reload} />
          </div>
        </Card>
      </div>

      <Attendance stage={s} rows={attendance.data ?? []} onSaved={attendance.reload} />

      {logbookAccess && <Logbook internshipId={id} />}

      {editing && (
        <InternshipDialog
          open
          internship={s}
          withUnits={withUnits}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            stage.reload();
          }}
        />
      )}
      <ConfirmDialog
        open={!!confirm}
        title={
          confirm === 'validate'
            ? 'Valider le stage'
            : confirm === 'cancelled'
              ? 'Annuler le stage'
              : confirm === 'ongoing'
                ? 'Démarrer le stage'
                : 'Terminer le stage'
        }
        message={
          confirm === 'validate' ? (
            <div className="space-y-3">
              <p>Une fois validé, le stage ne se modifie plus.</p>
              <Field
                label="Note finale sur 20"
                type="number"
                min={0}
                max={20}
                step="0.25"
                value={finalScore}
                onChange={(e) => setFinalScore(e.target.value)}
                hint={
                  s.proposedScore !== null
                    ? `Proposition : ${s.proposedScore} (moyenne des notes saisies).`
                    : undefined
                }
                error={fieldError(error, 'finalScore')}
              />
            </div>
          ) : confirm === 'cancelled' ? (
            <TextArea
              label="Motif"
              value={reason}
              onChange={setReason}
              rows={3}
              error={fieldError(error, 'reason')}
            />
          ) : (
            'Confirmer le changement d’état du stage ?'
          )
        }
        confirmLabel="Confirmer"
        danger={confirm === 'cancelled'}
        loading={busy}
        error={error && error.code !== 'VALIDATION_ERROR' ? error.message : undefined}
        onConfirm={() => void act()}
        onClose={() => {
          setConfirm(null);
          setError(null);
        }}
      />
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium text-navy">{value}</dd>
    </div>
  );
}

function Evaluations({ stage, onSaved }: { stage: InternshipDto; onSaved: () => void }) {
  const [editing, setEditing] = useState<'supervisor' | 'tutor' | null>(null);
  const block = (
    as: 'supervisor' | 'tutor',
    title: string,
    score: number | null,
    comment: string | null,
    can: boolean,
  ) => (
    <div className="rounded-lg border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-navy">{title}</p>
        {can && (
          <Button size="sm" variant="secondary" onClick={() => setEditing(as)}>
            {score === null ? 'Évaluer' : 'Modifier'}
          </Button>
        )}
      </div>
      <p className="mt-2 text-2xl font-semibold text-navy">
        {score !== null ? `${score} / 20` : '—'}
      </p>
      {comment && <p className="mt-1 text-sm whitespace-pre-line text-muted">{comment}</p>}
    </div>
  );
  return (
    <Card
      title="Évaluations"
      description={
        stage.proposedScore !== null ? `Moyenne proposée : ${stage.proposedScore} / 20` : undefined
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {block(
          'supervisor',
          'Encadreur',
          stage.supervisorScore,
          stage.supervisorComment,
          stage.can.evaluateAsSupervisor,
        )}
        {block(
          'tutor',
          'Tuteur enseignant',
          stage.tutorScore,
          stage.tutorComment,
          stage.can.evaluateAsTutor,
        )}
      </div>
      {editing && (
        <EvaluationDialog
          stage={stage}
          as={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onSaved();
          }}
        />
      )}
    </Card>
  );
}

function EvaluationDialog({
  stage,
  as,
  onClose,
  onSaved,
}: {
  stage: InternshipDto;
  as: 'supervisor' | 'tutor';
  onClose: () => void;
  onSaved: () => void;
}) {
  const [score, setScore] = useState(
    String((as === 'supervisor' ? stage.supervisorScore : stage.tutorScore) ?? ''),
  );
  const [comment, setComment] = useState(
    (as === 'supervisor' ? stage.supervisorComment : stage.tutorComment) ?? '',
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const r = await apiFetch(`/internships/${stage.id}/evaluation/${as}`, {
      body: { score: Number(score), comment },
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={as === 'supervisor' ? 'Évaluation de l’encadreur' : 'Évaluation du tuteur'}
    >
      <div className="space-y-4">
        <Field
          label="Note sur 20"
          type="number"
          min={0}
          max={20}
          step="0.25"
          value={score}
          onChange={(e) => setScore(e.target.value)}
          error={fieldError(error, 'score')}
        />
        <TextArea label="Appréciation" value={comment} onChange={setComment} rows={4} />
        {error && error.code !== 'VALIDATION_ERROR' && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Enregistrer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function Defense({ stage, onSaved }: { stage: InternshipDto; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    at: stage.defenseAt ? stage.defenseAt.slice(0, 16) : '',
    room: stage.defenseRoom ?? '',
    jury: stage.defenseJury ?? '',
    score: stage.defenseScore !== null ? String(stage.defenseScore) : '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  async function save() {
    const r = await apiFetch(`/internships/${stage.id}/defense`, {
      method: 'PUT',
      body: {
        defenseAt: form.at ? new Date(form.at).toISOString() : '',
        defenseRoom: form.room,
        defenseJury: form.jury,
        defenseScore: form.score === '' ? null : Number(form.score),
      },
    });
    if (!r.ok) return setError(r.error);
    setOpen(false);
    onSaved();
  }
  const editable = stage.can.manage && stage.status !== 'validated' && stage.status !== 'cancelled';
  return (
    <div className="border-t border-line pt-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-navy">Soutenance</p>
        {editable && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            {stage.defenseAt ? 'Modifier' : 'Programmer'}
          </Button>
        )}
      </div>
      {stage.defenseAt ? (
        <p className="mt-1 text-muted">
          {new Date(stage.defenseAt).toLocaleString('fr-FR', {
            dateStyle: 'full',
            timeStyle: 'short',
          })}
          {stage.defenseRoom ? ` · ${stage.defenseRoom}` : ''}
          {stage.defenseJury ? ` · Jury : ${stage.defenseJury}` : ''}
          {stage.defenseScore !== null ? ` · Note : ${stage.defenseScore} / 20` : ''}
        </p>
      ) : (
        <p className="mt-1 text-muted">Pas encore programmée.</p>
      )}
      {open && (
        <Dialog open onClose={() => setOpen(false)} title="Soutenance">
          <div className="space-y-4">
            <Field
              label="Date et heure"
              type="datetime-local"
              value={form.at}
              onChange={(e) => setForm({ ...form, at: e.target.value })}
              error={fieldError(error, 'defenseAt')}
            />
            <Field
              label="Salle"
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
            />
            <Field
              label="Jury"
              value={form.jury}
              onChange={(e) => setForm({ ...form, jury: e.target.value })}
              placeholder="Noms des membres du jury"
            />
            <Field
              label="Note de soutenance sur 20 (facultatif)"
              type="number"
              min={0}
              max={20}
              step="0.25"
              value={form.score}
              onChange={(e) => setForm({ ...form, score: e.target.value })}
              error={fieldError(error, 'defenseScore')}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button onClick={() => void save()}>Enregistrer</Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Attendance({
  stage,
  rows,
  onSaved,
}: {
  stage: InternshipDto;
  rows: InternshipAttendanceDto[];
  onSaved: () => void;
}) {
  const toast = useToast();
  const [date, setDate] = useState(today() < stage.endDate ? today() : stage.endDate);
  const [status, setStatus] = useState<InternshipAttendanceStatus>('present');
  const canRecord =
    (stage.can.manage || stage.can.evaluateAsSupervisor) &&
    stage.status !== 'validated' &&
    stage.status !== 'cancelled';
  async function record() {
    const r = await apiFetch(`/internships/${stage.id}/attendance`, { body: { date, status } });
    if (!r.ok) return toast.error(r.error.message);
    toast.success('Présence enregistrée.');
    onSaved();
  }
  const present = rows.filter((r) => r.status === 'present' || r.status === 'late').length;
  return (
    <Card
      title="Présences en stage"
      description={
        rows.length ? `${present} jour(s) de présence sur ${rows.length} relevé(s)` : undefined
      }
    >
      {canRecord && (
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Field
            label="Jour"
            type="date"
            min={stage.startDate}
            max={stage.endDate}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <SelectField
            label="Présence"
            value={status}
            onChange={(e) => setStatus(e.target.value as InternshipAttendanceStatus)}
          >
            {INTERNSHIP_ATTENDANCE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {INTERNSHIP_ATTENDANCE_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <Button icon={<CalendarCheck className="size-4" />} onClick={() => void record()}>
            Enregistrer
          </Button>
        </div>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Aucune présence relevée.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {rows.map((r) => (
            <li
              key={r.date}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                r.status === 'present'
                  ? 'bg-success/10 text-success'
                  : r.status === 'absent'
                    ? 'bg-danger/10 text-danger'
                    : 'bg-warning/15 text-navy'
              }`}
              title={INTERNSHIP_ATTENDANCE_LABELS[r.status]}
            >
              {frDate(r.date)} · {INTERNSHIP_ATTENDANCE_LABELS[r.status]}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
