'use client';

import {
  ATTENDANCE_STATUS_LABELS,
  JUSTIFICATION_STATUS_LABELS,
  type AttendanceStatus,
  type AttendanceSummary,
  type JustificationStatus,
} from '@educore/validation';
import { BarChart3, CalendarCheck, FileCheck2, Settings2, ShieldCheck } from 'lucide-react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';

export function AttendanceTabs() {
  const canTake = useCan('attendance.record.take');
  const canCorrect = useCan('attendance.record.correct');
  const canRules = useCan('attendance.threshold.manage');
  return (
    <SectionTabs
      label="Sections des présences"
      tabs={[
        ...(canTake
          ? [{ href: '/presences', label: 'Mes cours du jour', icon: CalendarCheck }]
          : !canCorrect
            ? [{ href: '/presences', label: 'Mes absences', icon: CalendarCheck }]
            : []),
        ...(canCorrect
          ? [{ href: '/presences/surveillance', label: 'Surveillance', icon: ShieldCheck }]
          : []),
        { href: '/presences/justificatifs', label: 'Justificatifs', icon: FileCheck2 },
        ...(canTake || canCorrect
          ? [{ href: '/presences/statistiques', label: 'Statistiques', icon: BarChart3 }]
          : []),
        ...(canRules ? [{ href: '/presences/regles', label: 'Règles', icon: Settings2 }] : []),
      ]}
    />
  );
}

const STATUS_TONES: Record<AttendanceStatus, 'success' | 'danger' | 'warning' | 'info'> = {
  present: 'success',
  absent: 'danger',
  late: 'warning',
  excused: 'info',
};

export function AttendanceBadge({
  status,
  lateMinutes,
}: {
  status: AttendanceStatus;
  lateMinutes?: number | null;
}) {
  return (
    <Badge tone={STATUS_TONES[status]}>
      {ATTENDANCE_STATUS_LABELS[status]}
      {status === 'late' && lateMinutes ? ` (${lateMinutes} min)` : ''}
    </Badge>
  );
}

const JUSTIFICATION_TONES: Record<JustificationStatus, 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export function JustificationBadge({ status }: { status: JustificationStatus }) {
  return <Badge tone={JUSTIFICATION_TONES[status]}>{JUSTIFICATION_STATUS_LABELS[status]}</Badge>;
}

export function SummaryLine({ summary }: { summary: AttendanceSummary }) {
  return (
    <span className="text-sm tabular-nums">
      <span className="text-success">{summary.present} présent(s)</span>
      {' · '}
      <span className="text-danger">{summary.absent} absent(s)</span>
      {' · '}
      <span className="text-amber-700">{summary.late} retard(s)</span>
      {summary.excused > 0 && (
        <>
          {' · '}
          <span className="text-primary">{summary.excused} excusé(s)</span>
        </>
      )}
    </span>
  );
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function frDay(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function initials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}
