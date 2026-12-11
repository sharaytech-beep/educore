'use client';

import {
  ATTENDANCE_METHOD_LABELS,
  ATTENDANCE_STATUS_LABELS,
  COURSE_TYPE_LABELS,
  type AttendanceCorrectionDto,
  type AttendanceSheetDto,
  type AttendanceSheetStudent,
  type AttendanceStatus,
  type QrTokenDto,
} from '@educore/validation';
import { History, Lock, QrCode, Save, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { AttendanceBadge, SummaryLine, frDay, initials } from './shared';

type Entry = { status: AttendanceStatus; lateMinutes: string };

const CHOICES: Array<{ status: AttendanceStatus; label: string; active: string }> = [
  { status: 'present', label: 'Présent', active: 'bg-success text-white border-success' },
  { status: 'absent', label: 'Absent', active: 'bg-danger text-white border-danger' },
  { status: 'late', label: 'Retard', active: 'bg-warning text-navy border-warning' },
];

/**
 * Feuille d'appel d'une séance (PRD module 07) : liste de la classe avec photos, tout le monde présent par défaut,
 * un toucher pour marquer absent ou en retard. Pensée pour le téléphone. Après le verrouillage, seules les
 * corrections motivées (scolarité, direction) sont possibles.
 */
export function AttendanceSheet({ scheduleSessionId }: { scheduleSessionId: string }) {
  const toast = useToast();
  const { data, error, loading, reload, mutate } = useApi<AttendanceSheetDto>(
    `/attendance/sessions/${scheduleSessionId}`,
  );
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [correcting, setCorrecting] = useState<AttendanceSheetStudent | null>(null);
  const [history, setHistory] = useState<AttendanceSheetStudent | null>(null);

  // État local initialisé depuis le serveur (présent par défaut pour les étudiants sans ligne).
  useEffect(() => {
    if (!data) return;
    setEntries((prev) => {
      const next: Record<string, Entry> = {};
      for (const s of data.students) {
        next[s.studentId] =
          prev[s.studentId] && !s.recordId
            ? prev[s.studentId]!
            : {
                status: s.status ?? 'present',
                lateMinutes: s.lateMinutes ? String(s.lateMinutes) : '',
              };
      }
      return next;
    });
  }, [data]);

  // Pendant le pointage QR, la liste se met à jour toute seule.
  useEffect(() => {
    if (!qrOpen) return;
    const timer = setInterval(reload, 10_000);
    return () => clearInterval(timer);
  }, [qrOpen, reload]);

  const supervisor = !!data && !data.canTake && data.canCorrect && !data.locked;
  const editable = !!data && (data.canTake || supervisor);

  const draft = useMemo(() => {
    const counts = { present: 0, absent: 0, late: 0, excused: 0 };
    for (const e of Object.values(entries)) counts[e.status] += 1;
    return counts;
  }, [entries]);

  if (loading && !data) return <Loading label="Chargement de la liste d’appel…" />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const s = data.session;

  function set(studentId: string, patch: Partial<Entry>) {
    setEntries((prev) => ({ ...prev, [studentId]: { ...prev[studentId]!, ...patch } }));
  }

  async function save() {
    setSaving(true);
    setSaveError(null);
    const records = data!.students.map((st) => {
      const e = entries[st.studentId] ?? { status: 'present' as const, lateMinutes: '' };
      return {
        studentId: st.studentId,
        status: e.status,
        ...(e.status === 'late' ? { lateMinutes: e.lateMinutes } : {}),
      };
    });
    const result = await apiFetch<AttendanceSheetDto>(
      `/attendance/sessions/${scheduleSessionId}/${supervisor ? 'supervision' : 'records'}`,
      { method: 'PUT', body: { records } },
    );
    setSaving(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    mutate(result.data);
    toast.success('Appel enregistré.');
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-navy">{s.subjectName}</h2>
            <p className="text-sm text-muted first-letter:uppercase">
              {frDay(s.date)} · {s.startTime}–{s.endTime} · {s.className} ·{' '}
              {COURSE_TYPE_LABELS[s.courseType]}
              {s.roomName ? ` · ${s.roomName}` : ''}
            </p>
            <p className="mt-1 text-sm text-muted">
              {data.takenAt
                ? `Appel enregistré${data.takenByName ? ` par ${data.takenByName}` : ''} le ${new Date(data.takenAt).toLocaleString('fr-FR')}.`
                : 'Appel pas encore fait.'}{' '}
              {data.locked
                ? 'Verrouillé : toute modification passe par une correction motivée.'
                : `Modifiable jusqu’au ${new Date(data.locksAt).toLocaleString('fr-FR')}.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.canTake && (
              <Button variant="secondary" onClick={() => setQrOpen(true)}>
                <QrCode className="size-4" />
                Pointage QR
              </Button>
            )}
          </div>
        </div>
        {s.status === 'cancelled' && (
          <div className="mt-3">
            <Alert tone="warning">Séance annulée : pas d’appel.</Alert>
          </div>
        )}
        {data.locked && (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted">
            <Lock className="size-4" aria-hidden />
            Appel verrouillé.
          </p>
        )}
      </Card>

      <Card className="space-y-3 p-0 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-0 sm:pt-0">
          <p className="text-sm text-muted">{data.students.length} étudiant(s)</p>
          <SummaryLine summary={editable ? draft : data.summary} />
        </div>
        {data.students.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted sm:px-0">
            Aucun étudiant inscrit dans cette classe.
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line sm:rounded-xl sm:border">
            {data.students.map((st) => {
              const e = entries[st.studentId] ?? { status: 'present' as const, lateMinutes: '' };
              return (
                <li
                  key={st.studentId}
                  className="flex flex-wrap items-center gap-3 px-4 py-3"
                  data-testid="attendance-row"
                >
                  {st.hasPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/v1/students/${st.studentId}/photo`}
                      alt=""
                      className="size-11 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-light text-sm font-semibold text-primary">
                      {initials(st.firstName, st.lastName)}
                    </span>
                  )}
                  <div className="min-w-40 flex-1">
                    <p className="font-medium text-navy">
                      {st.lastName} {st.firstName}
                    </p>
                    <p className="text-xs text-muted">
                      {st.matricule}
                      {st.method && st.method !== 'manual'
                        ? ` · ${ATTENDANCE_METHOD_LABELS[st.method]}`
                        : ''}
                      {st.justified ? ' · justifié' : ''}
                    </p>
                  </div>
                  {editable ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        className="flex overflow-hidden rounded-lg border border-line"
                        role="group"
                        aria-label={`Statut de ${st.firstName} ${st.lastName}`}
                      >
                        {CHOICES.map((c) => (
                          <button
                            key={c.status}
                            type="button"
                            aria-pressed={e.status === c.status}
                            onClick={() => set(st.studentId, { status: c.status })}
                            className={cn(
                              'min-h-11 min-w-20 border-l border-line px-3 text-sm font-medium first:border-l-0',
                              e.status === c.status
                                ? c.active
                                : 'bg-white text-muted hover:text-navy',
                            )}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                      {e.status === 'excused' && <AttendanceBadge status="excused" />}
                      {e.status === 'late' && (
                        <label className="flex items-center gap-1 text-sm text-muted">
                          <input
                            type="number"
                            min={1}
                            max={600}
                            inputMode="numeric"
                            value={e.lateMinutes}
                            onChange={(ev) => set(st.studentId, { lateMinutes: ev.target.value })}
                            className="h-11 w-20 rounded-lg border border-line px-2 text-navy"
                            aria-label={`Minutes de retard de ${st.firstName} ${st.lastName}`}
                          />
                          min
                        </label>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      {st.status ? (
                        <AttendanceBadge status={st.status} lateMinutes={st.lateMinutes} />
                      ) : (
                        <span className="text-sm text-muted">Non saisi</span>
                      )}
                      {data.canCorrect && st.recordId && (
                        <Button size="sm" variant="secondary" onClick={() => setCorrecting(st)}>
                          Corriger
                        </Button>
                      )}
                    </div>
                  )}
                  {st.corrections > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Corrections de ${st.firstName} ${st.lastName}`}
                      onClick={() => setHistory(st)}
                    >
                      <History className="size-4" />
                      {st.corrections}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {saveError && (
          <div className="px-4 sm:px-0">
            <Alert tone="error">{saveError.details?.[0]?.message ?? saveError.message}</Alert>
          </div>
        )}
        {editable && data.students.length > 0 && (
          <div className="sticky bottom-0 flex justify-end border-t border-line bg-white px-4 py-3 sm:static sm:border-0 sm:px-0 sm:py-0">
            <Button onClick={() => void save()} loading={saving} className="w-full sm:w-auto">
              <Save className="size-4" />
              {supervisor ? 'Enregistrer (surveillance)' : 'Enregistrer l’appel'}
            </Button>
          </div>
        )}
      </Card>

      {qrOpen && (
        <QrPanel
          scheduleSessionId={scheduleSessionId}
          alreadyOpen={data.qrOpenUntil}
          onClose={() => {
            setQrOpen(false);
            reload();
          }}
        />
      )}
      {correcting && (
        <CorrectDialog
          student={correcting}
          onClose={() => setCorrecting(null)}
          onSaved={(sheet) => {
            mutate(sheet);
            setCorrecting(null);
            toast.success('Correction enregistrée et tracée.');
          }}
        />
      )}
      {history && <HistoryDialog student={history} onClose={() => setHistory(null)} />}
    </div>
  );
}

// ─── QR dynamique ─────────────────────────────────────────────────────────────

function QrPanel({
  scheduleSessionId,
  alreadyOpen,
  onClose,
}: {
  scheduleSessionId: string;
  alreadyOpen: string | null;
  onClose: () => void;
}) {
  const [qr, setQr] = useState<QrTokenDto | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [minutes, setMinutes] = useState('10');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  async function open() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<QrTokenDto>(`/attendance/sessions/${scheduleSessionId}/qr`, {
      body: { minutes: Number(minutes) },
    });
    setBusy(false);
    if (!result.ok) setError(result.error);
    else setQr(result.data);
  }

  // QR déjà ouvert : on reprend le jeton courant.
  useEffect(() => {
    if (!alreadyOpen) return;
    void apiFetch<QrTokenDto>(`/attendance/sessions/${scheduleSessionId}/qr`).then((r) => {
      if (r.ok) setQr(r.data);
    });
  }, [alreadyOpen, scheduleSessionId]);

  // Rotation : nouveau jeton à chaque fenêtre de 30 s.
  useEffect(() => {
    if (!qr) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const wait = Math.max(500, new Date(qr.expiresAt).getTime() - Date.now() + 300);
    const refresh = setTimeout(() => {
      void apiFetch<QrTokenDto>(`/attendance/sessions/${scheduleSessionId}/qr`).then((r) => {
        if (r.ok) setQr(r.data);
        else {
          setQr(null);
          setError(r.error);
        }
      });
    }, wait);
    return () => {
      clearInterval(tick);
      clearTimeout(refresh);
    };
  }, [qr, scheduleSessionId]);

  async function close() {
    if (qr) await apiFetch(`/attendance/sessions/${scheduleSessionId}/qr`, { method: 'DELETE' });
    onClose();
  }

  const remaining = qr
    ? Math.max(0, Math.round((new Date(qr.openUntil).getTime() - now) / 60_000))
    : 0;

  return (
    <Dialog open onClose={onClose} title="Pointage par QR code">
      <div className="space-y-4">
        {qr ? (
          <>
            <p className="text-sm">
              Les étudiants scannent ce code avec leur téléphone (connectés à leur compte). Il
              change toutes les 30 secondes : une photo transmise ne sert pas longtemps.
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qr.image}
              alt="QR code de pointage"
              className="mx-auto aspect-square w-full max-w-xs rounded-lg border border-line"
            />
            <p className="text-center text-sm text-muted">
              Ouvert encore {remaining} min · nouveau code dans{' '}
              {Math.max(0, Math.ceil((new Date(qr.expiresAt).getTime() - now) / 1000))} s
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                Masquer
              </Button>
              <Button variant="danger" onClick={() => void close()}>
                <X className="size-4" />
                Fermer le pointage
              </Button>
            </div>
          </>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void open();
            }}
          >
            <p className="text-sm">
              Ouvrez le pointage pendant la séance. Au-delà du délai de tolérance, un pointage
              compte comme un retard.
            </p>
            <SelectField
              label="Durée d’ouverture"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            >
              {['5', '10', '15', '30'].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </SelectField>
            {error && <Alert tone="error">{error.message}</Alert>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Annuler
              </Button>
              <Button type="submit" loading={busy}>
                <QrCode className="size-4" />
                Afficher le QR code
              </Button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}

// ─── Corrections ──────────────────────────────────────────────────────────────

function CorrectDialog({
  student,
  onClose,
  onSaved,
}: {
  student: AttendanceSheetStudent;
  onClose: () => void;
  onSaved: (sheet: AttendanceSheetDto) => void;
}) {
  const [status, setStatus] = useState<AttendanceStatus>(student.status ?? 'present');
  const [lateMinutes, setLateMinutes] = useState(
    student.lateMinutes ? String(student.lateMinutes) : '',
  );
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<AttendanceSheetDto>(
      `/attendance/records/${student.recordId}/correct`,
      { body: { status, reason, ...(status === 'late' ? { lateMinutes } : {}) } },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  return (
    <Dialog open onClose={onClose} title={`Corriger — ${student.lastName} ${student.firstName}`}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm">
          Statut actuel : {student.status ? ATTENDANCE_STATUS_LABELS[student.status] : 'non saisi'}.
          La correction est enregistrée avec l’ancienne valeur, l’auteur et le motif.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Nouveau statut *"
            value={status}
            onChange={(e) => setStatus(e.target.value as AttendanceStatus)}
            error={fieldError(error, 'status')}
          >
            {(['present', 'absent', 'late', 'excused'] as const).map((st) => (
              <option key={st} value={st}>
                {ATTENDANCE_STATUS_LABELS[st]}
              </option>
            ))}
          </SelectField>
          {status === 'late' && (
            <Field
              label="Minutes de retard *"
              type="number"
              min={1}
              max={600}
              value={lateMinutes}
              onChange={(e) => setLateMinutes(e.target.value)}
              error={fieldError(error, 'lateMinutes')}
            />
          )}
        </div>
        <TextArea
          label="Motif *"
          value={reason}
          onChange={setReason}
          rows={2}
          error={fieldError(error, 'reason')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer la correction
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function HistoryDialog({
  student,
  onClose,
}: {
  student: AttendanceSheetStudent;
  onClose: () => void;
}) {
  const { data, error, loading, reload } = useApi<AttendanceCorrectionDto[]>(
    `/attendance/records/${student.recordId}/corrections`,
  );
  return (
    <Dialog open onClose={onClose} title={`Corrections — ${student.lastName} ${student.firstName}`}>
      {error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : (
        <ul className="space-y-3">
          {(data ?? []).map((c) => (
            <li key={c.id} className="rounded-lg border border-line p-3 text-sm">
              <p className="flex flex-wrap items-center gap-2">
                {c.oldStatus ? (
                  <AttendanceBadge status={c.oldStatus} lateMinutes={c.oldLateMinutes} />
                ) : (
                  'Non saisi'
                )}
                <span aria-hidden>→</span>
                <AttendanceBadge status={c.newStatus} lateMinutes={c.newLateMinutes} />
              </p>
              <p className="mt-1">{c.reason}</p>
              <p className="mt-1 text-xs text-muted">
                {c.createdByName ?? 'Système'} · {new Date(c.createdAt).toLocaleString('fr-FR')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
