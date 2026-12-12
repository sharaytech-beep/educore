'use client';

import type { ScheduleSessionDto } from '@educore/validation';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';

/** Date du jour à Dakar (AAAA-MM-JJ). */
export function todayDakar(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dakar' }).format(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Lundi de la semaine d'une date. */
function monday(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return addDays(iso, -((d.getUTCDay() + 6) % 7));
}

export function dayLabel(iso: string, today = todayDakar()): string {
  if (iso === today) return 'Aujourd’hui';
  if (iso === addDays(today, 1)) return 'Demain';
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-SN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/** Carte d'une séance (emploi du temps des portails). */
export function SessionCard({
  session,
  show,
}: {
  session: ScheduleSessionDto;
  show: 'teacher' | 'class';
}) {
  const cancelled = session.status === 'cancelled';
  return (
    <div className="flex gap-3 rounded-xl border border-line bg-white p-3 shadow-card">
      <div className="w-14 shrink-0 text-center tabular-nums">
        <p className="text-sm font-semibold text-navy">{session.startTime}</p>
        <p className="text-xs text-muted">{session.endTime}</p>
      </div>
      <div className="min-w-0 flex-1 border-l border-line pl-3">
        <p className={cancelled ? 'font-medium text-muted line-through' : 'font-medium text-navy'}>
          {session.subjectName}
        </p>
        <p className="truncate text-sm text-muted">
          {show === 'teacher' ? session.teacherName : session.className}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
          {session.roomName && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden /> {session.roomName}
            </span>
          )}
          {cancelled && <Badge tone="danger">Annulée</Badge>}
          {session.isException && !cancelled && <Badge tone="warning">Modifiée</Badge>}
        </div>
      </div>
    </div>
  );
}

/**
 * Emploi du temps à la semaine, en liste par jour (lisible sur téléphone). Séances lues dans l'API des emplois du
 * temps (module 10), qui applique la portée de l'utilisateur.
 */
export function WeekAgenda({ query, show }: { query: string; show: 'teacher' | 'class' }) {
  const [start, setStart] = useState(() => monday(todayDakar()));
  const end = addDays(start, 6);
  const { data, error, loading, reload } = useApi<ScheduleSessionDto[]>(
    `/schedule-sessions?${query}&from=${start}&to=${end}&includeCancelled=true`,
  );
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const range = `${new Date(`${start}T12:00:00Z`).toLocaleDateString('fr-SN', { day: 'numeric', month: 'short', timeZone: 'UTC' })} – ${new Date(`${end}T12:00:00Z`).toLocaleDateString('fr-SN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={<ChevronLeft className="size-4" />}
          onClick={() => setStart(addDays(start, -7))}
          aria-label="Semaine précédente"
        />
        <div className="text-center">
          <p className="text-sm font-medium text-navy">{range}</p>
          {start !== monday(todayDakar()) && (
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => setStart(monday(todayDakar()))}
            >
              Revenir à cette semaine
            </button>
          )}
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={<ChevronRight className="size-4" />}
          onClick={() => setStart(addDays(start, 7))}
          aria-label="Semaine suivante"
        />
      </div>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="Aucune séance cette semaine" />
      ) : (
        days.map((d) => {
          const sessions = (data ?? []).filter((s) => s.date === d);
          if (sessions.length === 0) return null;
          return (
            <section key={d} className="space-y-2">
              <h2 className="text-sm font-semibold capitalize text-navy">{dayLabel(d)}</h2>
              {sessions.map((s) => (
                <SessionCard key={s.id} session={s} show={show} />
              ))}
            </section>
          );
        })
      )}
    </div>
  );
}
