'use client';

import {
  SCHEDULE_SESSION_STATUS_LABELS,
  type ScheduleConflict,
  type ScheduleSessionStatus,
} from '@educore/validation';
import { AlertTriangle, Ban, CalendarDays, DoorOpen, LayoutList } from 'lucide-react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';

export function SchedulesTabs() {
  const canManage = useCan('schedules.schedule.manage');
  return (
    <SectionTabs
      label="Sections des emplois du temps"
      tabs={[
        { href: '/emplois-du-temps', label: 'Calendrier', icon: CalendarDays },
        { href: '/emplois-du-temps/classes', label: 'Par classe', icon: LayoutList },
        ...(canManage
          ? [
              {
                href: '/emplois-du-temps/reservations',
                label: 'Réservations de salles',
                icon: DoorOpen,
              },
            ]
          : []),
      ]}
    />
  );
}

const STATUS_TONES: Record<ScheduleSessionStatus, 'info' | 'success' | 'neutral'> = {
  planned: 'info',
  done: 'success',
  cancelled: 'neutral',
};

export function SessionStatusBadge({ status }: { status: ScheduleSessionStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{SCHEDULE_SESSION_STATUS_LABELS[status]}</Badge>;
}

export const WEEKDAY_LABELS = [
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
];

// ─── Dates murales (AAAA-MM-JJ, sans fuseau : le serveur fait foi pour les heures) ─────────────────

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 1 = lundi … 7 = dimanche. */
export function weekdayOf(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;
}

export function mondayOf(iso: string): string {
  return shiftDate(iso, 1 - weekdayOf(iso));
}

export function frDay(iso: string, options: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...options,
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function toMinutes(time: string): number {
  const [h = '0', m = '0'] = time.split(':');
  return Number(h) * 60 + Number(m);
}

export function fromMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Couleur stable par matière (blocs du calendrier), tirée de la palette EDUCORE. */
const SUBJECT_COLORS = [
  'border-l-primary bg-primary-light text-navy',
  'border-l-success bg-green-50 text-navy',
  'border-l-warning bg-amber-50 text-navy',
  'border-l-navy bg-slate-100 text-navy',
  'border-l-sky-500 bg-sky-50 text-navy',
  'border-l-violet-500 bg-violet-50 text-navy',
];

export function subjectColor(subjectId: string): string {
  let hash = 0;
  for (const ch of subjectId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length]!;
}

/** Liste des conflits renvoyés par le serveur : bloquants d'abord, puis avertissements. */
export function ConflictList({ conflicts }: { conflicts: ScheduleConflict[] }) {
  if (conflicts.length === 0) return null;
  const sorted = [...conflicts].sort((a, b) => Number(b.blocking) - Number(a.blocking));
  return (
    <ul className="max-h-48 space-y-1.5 overflow-y-auto text-sm">
      {sorted.map((c, i) => (
        <li
          key={`${c.kind}-${c.date}-${i}`}
          className={`flex gap-2 rounded-lg px-3 py-2 ${c.blocking ? 'bg-red-50 text-danger' : 'bg-amber-50 text-amber-800'}`}
        >
          {c.blocking ? (
            <Ban className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          <span>
            <span className="font-medium">{c.blocking ? 'Bloquant' : 'Avertissement'}</span>
            {' — '}
            {c.message}
          </span>
        </li>
      ))}
    </ul>
  );
}
