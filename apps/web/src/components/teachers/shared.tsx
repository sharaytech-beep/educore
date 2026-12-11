'use client';

import {
  COURSE_TYPE_LABELS,
  TEACHER_STATUS_LABELS,
  TEACHING_HOURS_STATUS_LABELS,
  VACATION_STATUS_LABELS,
  type CourseType,
  type PaginatedResult,
  type SubjectDto,
  type TeacherStatus,
  type TeacherSummaryDto,
  type TeachingHoursStatus,
  type VacationStatus,
} from '@educore/validation';
import { CalendarCheck, ClipboardList, Users, Wallet } from 'lucide-react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';
import { useApi } from '@/lib/use-api';

export function TeachersTabs() {
  const canRead = useCan('teachers.teacher.read');
  const canPayroll = useCan('teachers.payroll.read');
  return (
    <SectionTabs
      label="Sections des enseignants"
      tabs={[
        ...(canRead
          ? [
              { href: '/enseignants', label: 'Enseignants', icon: Users },
              { href: '/enseignants/affectations', label: 'Affectations', icon: ClipboardList },
              { href: '/enseignants/heures', label: 'Heures', icon: CalendarCheck },
            ]
          : []),
        ...(canPayroll
          ? [{ href: '/enseignants/vacations', label: 'Vacations', icon: Wallet }]
          : []),
      ]}
    />
  );
}

export function TeacherStatusBadge({ status }: { status: TeacherStatus }) {
  return (
    <Badge tone={status === 'permanent' ? 'info' : 'neutral'}>
      {TEACHER_STATUS_LABELS[status]}
    </Badge>
  );
}

const HOURS_TONES: Record<TeachingHoursStatus, 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  validated: 'success',
  rejected: 'danger',
};

export function HoursStatusBadge({ status }: { status: TeachingHoursStatus }) {
  return <Badge tone={HOURS_TONES[status]}>{TEACHING_HOURS_STATUS_LABELS[status]}</Badge>;
}

const VACATION_TONES: Record<VacationStatus, 'warning' | 'success' | 'neutral'> = {
  validated: 'warning',
  paid: 'success',
  cancelled: 'neutral',
};

export function VacationStatusBadge({ status }: { status: VacationStatus }) {
  return <Badge tone={VACATION_TONES[status]}>{VACATION_STATUS_LABELS[status]}</Badge>;
}

export function courseTypeLabel(type: CourseType): string {
  return COURSE_TYPE_LABELS[type];
}

/** Heures décimales → « 12 h 30 ». */
export function formatHours(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

export function formatMinutes(minutes: number): string {
  return formatHours(minutes / 60);
}

/** Enseignants actifs (listes de choix). */
export function useTeacherOptions() {
  const { data } = useApi<PaginatedResult<TeacherSummaryDto>>(
    '/teachers?pageSize=100&sort=lastName',
  );
  return data?.data ?? [];
}

export function useSubjectOptions() {
  const { data } = useApi<PaginatedResult<SubjectDto>>('/subjects?pageSize=100&sort=name');
  return data?.data ?? [];
}

/** Date AAAA-MM-JJ du jour, à Dakar. */
export function todayIso(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Dakar' });
}
