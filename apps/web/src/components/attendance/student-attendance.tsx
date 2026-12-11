'use client';

import {
  ATTENDANCE_ALERT_LABELS,
  ATTENDANCE_METHOD_LABELS,
  type PaginatedResult,
  type StudentAttendanceDto,
  type StudentListItem,
} from '@educore/validation';
import { AlertTriangle, CalendarX, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { KpiCard } from '@/components/ui/kpi-card';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';
import { JustificationsTable } from './justifications';
import { AttendanceBadge, frDay } from './shared';

/**
 * Absences d'un étudiant (scénario 4 : « les absences sont enregistrées dans les dossiers étudiants ») : totaux de
 * l'année, alertes, historique des séances et justificatifs. Onglet de la fiche étudiant et page de l'étudiant.
 */
export function StudentAttendance({ studentId }: { studentId: string }) {
  const { data, error, loading, reload } = useApi<StudentAttendanceDto>(
    `/students/${studentId}/attendance`,
  );
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const t = data.totals;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Séances appelées"
          value={String(t.sessions)}
          icon={<CheckCircle2 className="size-5" />}
          tone="primary"
        />
        <KpiCard
          label="Absences non justifiées"
          value={String(t.unjustifiedAbsences)}
          hint={`${t.absenceRate} % des séances`}
          icon={<CalendarX className="size-5" />}
          tone="warning"
        />
        <KpiCard
          label="Retards"
          value={String(t.late)}
          icon={<Clock className="size-5" />}
          tone="navy"
        />
        <KpiCard
          label="Absences excusées"
          value={String(t.excused)}
          icon={<ShieldCheck className="size-5" />}
          tone="success"
        />
      </div>
      {data.alerts.length > 0 && (
        <Card title="Alertes">
          <ul className="space-y-2">
            {data.alerts.map((a) => (
              <li
                key={a.kind}
                className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"
              >
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {ATTENDANCE_ALERT_LABELS[a.kind]} : {a.value}
                {a.kind === 'absence_rate' ? ' %' : ''} (seuil {a.threshold}
                {a.kind === 'absence_rate' ? ' %' : ''}) — le{' '}
                {new Date(a.createdAt).toLocaleDateString('fr-FR')}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Historique des séances">
        {data.records.length === 0 ? (
          <EmptyState title="Aucun appel enregistré">
            Les appels faits par les enseignants apparaîtront ici.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {data.records.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm"
              >
                <span className="w-56 text-navy first-letter:uppercase">
                  {frDay(r.date)}, {r.startTime}–{r.endTime}
                </span>
                <span className="min-w-40 flex-1 font-medium text-navy">{r.subjectName}</span>
                <span className="text-xs text-muted">
                  {ATTENDANCE_METHOD_LABELS[r.method]}
                  {r.justified ? ' · justifié' : ''}
                  {r.corrected ? ' · corrigé' : ''}
                </span>
                <AttendanceBadge status={r.status} lateMinutes={r.lateMinutes} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <JustificationsTable studentId={studentId} />
    </div>
  );
}

/** Page « Mes absences » d'un étudiant ou d'un parent : un bloc par dossier lié au compte. */
export function MyAttendance() {
  const { data, error, loading, reload } =
    useApi<PaginatedResult<StudentListItem>>('/students?pageSize=20');
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  const students = data?.data ?? [];
  if (students.length === 0) {
    return (
      <EmptyState title="Aucun dossier étudiant lié à votre compte">
        Rapprochez-vous de la scolarité.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-8">
      {students.map((s) => (
        <section key={s.id} className="space-y-4">
          {students.length > 1 && (
            <h2 className="text-lg font-semibold text-navy">
              {s.lastName} {s.firstName}
            </h2>
          )}
          <StudentAttendance studentId={s.id} />
        </section>
      ))}
    </div>
  );
}
