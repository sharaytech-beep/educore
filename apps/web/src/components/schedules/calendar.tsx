'use client';

import {
  COURSE_TYPE_LABELS,
  type ClassDto,
  type PaginatedResult,
  type ProgramDto,
  type RoomDto,
  type ScheduleSessionDto,
  type TeacherSummaryDto,
} from '@educore/validation';
import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Repeat,
} from 'lucide-react';
import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import {
  CancelSessionDialog,
  CompleteSessionDialog,
  EndSeriesDialog,
  MoveSessionDialog,
  OneOffSessionDialog,
  SeriesDialog,
} from './dialogs';
import {
  ConflictList,
  SessionStatusBadge,
  frDay,
  fromMinutes,
  mondayOf,
  shiftDate,
  subjectColor,
  toMinutes,
  todayIso,
  weekdayOf,
} from './shared';

type View = 'week' | 'day' | 'list';
type Filters = { classId: string; teacherId: string; roomId: string; programId: string };
type Pending =
  | { kind: 'detail'; session: ScheduleSessionDto }
  | {
      kind: 'move';
      session: ScheduleSessionDto;
      proposal?: { date: string; startTime: string; endTime: string };
    }
  | { kind: 'cancel' | 'complete' | 'endSeries'; session: ScheduleSessionDto }
  | { kind: 'series' | 'oneOff'; date?: string };

const PX_PER_MIN = 0.9;
const SNAP = 15;

/**
 * Calendrier des séances (PRD §10.10) : vues semaine, jour et liste, filtres par classe, enseignant, salle et filière.
 * Les données viennent de l'API (portée appliquée côté serveur : un enseignant voit ses séances et ses classes,
 * un étudiant ou un parent sa classe). Glisser une séance propose un déplacement, contrôlé par le serveur.
 */
export function ScheduleCalendar() {
  const toast = useToast();
  const canManage = useCan('schedules.schedule.manage');
  const canComplete = useCan('schedules.session.complete');
  const canFilterStructure = useCan('academics.structure.read');
  const canFilterTeachers = useCan('teachers.teacher.read') && canFilterStructure;
  const canFilterRooms = useCan('institution.settings.read');

  const [view, setView] = useState<View>('week');
  // Téléphone : la grille de la semaine est trop large, on ouvre sur la liste.
  useEffect(() => {
    if (window.matchMedia('(max-width: 639px)').matches) setView('list');
  }, []);
  const [anchor, setAnchor] = useState(todayIso());
  const [filters, setFilters] = useState<Filters>({
    classId: '',
    teacherId: '',
    roomId: '',
    programId: '',
  });
  const [includeCancelled, setIncludeCancelled] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [exporting, setExporting] = useState<'pdf' | 'ics' | null>(null);

  const range = useMemo(() => {
    if (view === 'day') return { from: anchor, to: anchor };
    const monday = mondayOf(anchor);
    return { from: monday, to: shiftDate(monday, view === 'list' ? 27 : 6) };
  }, [view, anchor]);

  const query = useMemo(() => {
    const q = new URLSearchParams({ from: range.from, to: range.to });
    for (const [k, v] of Object.entries(filters)) if (v) q.set(k, v);
    if (includeCancelled) q.set('includeCancelled', 'true');
    return q.toString();
  }, [range, filters, includeCancelled]);

  const { data, error, loading, reload } = useApi<ScheduleSessionDto[]>(
    `/schedule-sessions?${query}`,
  );
  const sessions = data ?? [];

  const classes =
    useApi<PaginatedResult<ClassDto>>(canFilterStructure ? '/classes?pageSize=100&sort=name' : null)
      .data?.data ?? [];
  const programs =
    useApi<PaginatedResult<ProgramDto>>(
      canFilterStructure ? '/programs?pageSize=100&sort=name' : null,
    ).data?.data ?? [];
  const teachers =
    useApi<PaginatedResult<TeacherSummaryDto>>(
      canFilterTeachers ? '/teachers?pageSize=100&sort=lastName' : null,
    ).data?.data ?? [];
  const rooms =
    useApi<PaginatedResult<RoomDto>>(canFilterRooms ? '/rooms?pageSize=100&sort=name' : null).data
      ?.data ?? [];

  function step(direction: -1 | 1) {
    setAnchor((a) => shiftDate(a, direction * (view === 'day' ? 1 : view === 'list' ? 28 : 7)));
  }

  function done() {
    setPending(null);
    reload();
  }

  async function exportFile(kind: 'pdf' | 'ics') {
    setExporting(kind);
    const result = await downloadFile(`/schedule-sessions/export.${kind}?${query}`);
    setExporting(null);
    if (!result.ok) toast.error(result.error.message);
  }

  const title =
    view === 'day'
      ? frDay(anchor, { year: 'numeric' })
      : `Du ${frDay(range.from, { weekday: undefined })} au ${frDay(range.to, { weekday: undefined, year: 'numeric' })}`;

  const filterSelect = (
    key: keyof Filters,
    label: string,
    options: Array<{ id: string; label: string }>,
  ) => (
    <div className="w-44">
      <SelectField
        label={label}
        value={filters[key]}
        onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.value }))}
      >
        <option value="">Tous</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </SelectField>
    </div>
  );

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => step(-1)} aria-label="Précédent">
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setAnchor(todayIso())}>
            Aujourd’hui
          </Button>
          <Button variant="secondary" size="sm" onClick={() => step(1)} aria-label="Suivant">
            <ChevronRight className="size-4" />
          </Button>
          <h2 className="ml-2 font-semibold text-navy first-letter:uppercase">{title}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label="Vue">
            {(
              [
                ['week', 'Semaine'],
                ['day', 'Jour'],
                ['list', 'Liste'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={cn(
                  'rounded-md px-3 py-1 text-sm',
                  view === v ? 'bg-primary text-white' : 'text-muted hover:text-navy',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Button
            variant="secondary"
            size="sm"
            loading={exporting === 'pdf'}
            onClick={() => void exportFile('pdf')}
          >
            <FileDown className="size-4" />
            PDF
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={exporting === 'ics'}
            onClick={() => void exportFile('ics')}
          >
            <Download className="size-4" />
            iCal
          </Button>
          {canManage && (
            <>
              <Button size="sm" variant="secondary" onClick={() => setPending({ kind: 'oneOff' })}>
                <CalendarPlus className="size-4" />
                Séance ponctuelle
              </Button>
              <Button size="sm" onClick={() => setPending({ kind: 'series' })}>
                <Repeat className="size-4" />
                Nouvelle série
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="filter-row flex flex-wrap items-end gap-3">
        {canFilterStructure &&
          filterSelect(
            'classId',
            'Classe',
            classes.map((c) => ({ id: c.id, label: c.name })),
          )}
        {canFilterStructure &&
          filterSelect(
            'programId',
            'Filière',
            programs.map((p) => ({ id: p.id, label: p.name })),
          )}
        {canFilterTeachers &&
          filterSelect(
            'teacherId',
            'Enseignant',
            teachers.map((t) => ({ id: t.id, label: t.fullName })),
          )}
        {canFilterRooms &&
          filterSelect(
            'roomId',
            'Salle',
            rooms.map((r) => ({ id: r.id, label: r.name })),
          )}
        <div className="pb-2">
          <CheckboxField
            label="Afficher les séances annulées"
            checked={includeCancelled}
            onChange={setIncludeCancelled}
          />
        </div>
      </div>

      {error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <Loading label="Chargement de l’emploi du temps…" />
      ) : view === 'list' ? (
        <ListView sessions={sessions} onOpen={(s) => setPending({ kind: 'detail', session: s })} />
      ) : (
        <GridView
          days={
            view === 'day'
              ? [anchor]
              : Array.from({ length: 7 }, (_, i) => shiftDate(range.from, i)).filter(
                  (d) => weekdayOf(d) < 7 || sessions.some((s) => s.date === d),
                )
          }
          sessions={sessions}
          canDrag={canManage}
          onOpen={(s) => setPending({ kind: 'detail', session: s })}
          onDrop={(session, proposal) => setPending({ kind: 'move', session, proposal })}
        />
      )}

      {!error && data && sessions.length === 0 && (
        <EmptyState icon={<CalendarDays className="size-5" />} title="Aucune séance sur la période">
          {canManage
            ? 'Créez une série hebdomadaire ou une séance ponctuelle pour une classe.'
            : 'Aucun cours n’est planifié pour vous sur cette période.'}
        </EmptyState>
      )}

      {pending?.kind === 'detail' && (
        <SessionDetail
          session={pending.session}
          canManage={canManage}
          canComplete={canComplete}
          onClose={() => setPending(null)}
          onAction={(kind) => setPending({ kind, session: pending.session })}
        />
      )}
      {pending?.kind === 'move' && (
        <MoveSessionDialog
          session={pending.session}
          proposal={pending.proposal}
          onClose={() => setPending(null)}
          onSaved={done}
        />
      )}
      {pending?.kind === 'cancel' && (
        <CancelSessionDialog
          session={pending.session}
          onClose={() => setPending(null)}
          onSaved={done}
        />
      )}
      {pending?.kind === 'complete' && (
        <CompleteSessionDialog
          session={pending.session}
          onClose={() => setPending(null)}
          onSaved={done}
        />
      )}
      {pending?.kind === 'endSeries' && (
        <EndSeriesDialog
          session={pending.session}
          onClose={() => setPending(null)}
          onSaved={done}
        />
      )}
      {pending?.kind === 'series' && (
        <SeriesDialog onClose={() => setPending(null)} onSaved={done} />
      )}
      {pending?.kind === 'oneOff' && (
        <OneOffSessionDialog
          initialDate={pending.date}
          onClose={() => setPending(null)}
          onSaved={done}
        />
      )}
    </Card>
  );
}

// ─── Vue grille (semaine / jour) ───────────────────────────────────────────────

/** Répartit en colonnes les séances qui se chevauchent dans une même journée (vue non filtrée). */
function layout(sessions: ScheduleSessionDto[]) {
  const sorted = [...sessions].sort(
    (a, b) => toMinutes(a.startTime) - toMinutes(b.startTime) || a.id.localeCompare(b.id),
  );
  const placed: Array<{ session: ScheduleSessionDto; lane: number; lanes: number }> = [];
  let cluster: typeof placed = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    for (const p of cluster) p.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };
  for (const s of sorted) {
    const start = toMinutes(s.startTime);
    const end = toMinutes(s.endTime);
    if (start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((e) => e <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else laneEnds[lane] = end;
    const item = { session: s, lane, lanes: 1 };
    cluster.push(item);
    placed.push(item);
    clusterEnd = Math.max(clusterEnd, end);
  }
  flush();
  return placed;
}

function GridView({
  days,
  sessions,
  canDrag,
  onOpen,
  onDrop,
}: {
  days: string[];
  sessions: ScheduleSessionDto[];
  canDrag: boolean;
  onOpen: (s: ScheduleSessionDto) => void;
  onDrop: (
    s: ScheduleSessionDto,
    proposal: { date: string; startTime: string; endTime: string },
  ) => void;
}) {
  const [dragging, setDragging] = useState<{ session: ScheduleSessionDto; offset: number } | null>(
    null,
  );
  const [hover, setHover] = useState<string | null>(null);

  const startHour = Math.min(7, ...sessions.map((s) => Math.floor(toMinutes(s.startTime) / 60)));
  const endHour = Math.max(20, ...sessions.map((s) => Math.ceil(toMinutes(s.endTime) / 60)));
  const top = startHour * 60;
  const height = (endHour - startHour) * 60 * PX_PER_MIN;
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const today = todayIso();

  function drop(e: DragEvent<HTMLDivElement>, date: string) {
    e.preventDefault();
    setHover(null);
    if (!dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const duration = toMinutes(dragging.session.endTime) - toMinutes(dragging.session.startTime);
    const raw = top + (e.clientY - rect.top - dragging.offset) / PX_PER_MIN;
    const start = Math.max(0, Math.min(24 * 60 - duration, Math.round(raw / SNAP) * SNAP));
    const proposal = {
      date,
      startTime: fromMinutes(start),
      endTime: fromMinutes(start + duration),
    };
    const s = dragging.session;
    setDragging(null);
    if (
      proposal.date === s.date &&
      proposal.startTime === s.startTime &&
      proposal.endTime === s.endTime
    ) {
      return;
    }
    onDrop(s, proposal);
  }

  return (
    <div className="relative overflow-x-auto rounded-xl border border-line">
      <div className={cn('flex', days.length > 1 && 'min-w-[720px]')}>
        <div className="w-14 shrink-0 border-r border-line bg-surface/60">
          <div className="h-12 border-b border-line" />
          <div className="relative" style={{ height }}>
            {hours.map((h) => (
              <span
                key={h}
                className="absolute right-2 -translate-y-1/2 text-xs text-muted tabular-nums"
                style={{ top: (h * 60 - top) * PX_PER_MIN }}
              >
                {h > startHour ? `${h} h` : ''}
              </span>
            ))}
          </div>
        </div>
        {days.map((date) => {
          const daySessions = sessions.filter((s) => s.date === date);
          return (
            <div key={date} className="min-w-0 flex-1 border-r border-line last:border-r-0">
              <div
                className={cn(
                  'flex h-12 flex-col items-center justify-center border-b border-line text-sm',
                  date === today ? 'bg-primary-light text-primary' : 'text-navy',
                )}
              >
                <span className="font-medium first-letter:uppercase">
                  {frDay(date, { day: undefined, month: undefined, weekday: 'long' })}
                </span>
                <span className="text-xs text-muted">
                  {frDay(date, { weekday: undefined, month: 'short' })}
                </span>
              </div>
              <div
                className={cn('relative', hover === date && 'bg-primary-light/40')}
                style={{ height }}
                onDragOver={(e) => {
                  if (!dragging) return;
                  e.preventDefault();
                  setHover(date);
                }}
                onDragLeave={() => setHover((h) => (h === date ? null : h))}
                onDrop={(e) => drop(e, date)}
              >
                {hours.map((h) => (
                  <div
                    key={h}
                    className="absolute inset-x-0 border-t border-line/70"
                    style={{ top: (h * 60 - top) * PX_PER_MIN }}
                  />
                ))}
                {layout(daySessions).map(({ session: s, lane, lanes }) => {
                  const draggable = canDrag && s.status === 'planned';
                  const y = (toMinutes(s.startTime) - top) * PX_PER_MIN;
                  const h = (toMinutes(s.endTime) - toMinutes(s.startTime)) * PX_PER_MIN;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      draggable={draggable}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', s.id);
                        setDragging({
                          session: s,
                          offset: e.clientY - e.currentTarget.getBoundingClientRect().top,
                        });
                      }}
                      onDragEnd={() => {
                        setDragging(null);
                        setHover(null);
                      }}
                      onClick={() => onOpen(s)}
                      title={`${s.subjectName} — ${s.className} — ${s.teacherName}`}
                      className={cn(
                        'absolute overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-left text-xs shadow-sm transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
                        subjectColor(s.subjectId),
                        s.status === 'cancelled' && 'opacity-50 line-through',
                        s.status === 'done' && 'ring-1 ring-success/40',
                        draggable && 'cursor-grab active:cursor-grabbing',
                      )}
                      style={{
                        top: y + 1,
                        height: Math.max(h - 2, 18),
                        left: `calc(${(lane / lanes) * 100}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                      }}
                    >
                      <span className="flex items-center gap-1 font-semibold">
                        <span className="truncate">{s.subjectName}</span>
                        {s.warnings.length > 0 && (
                          <AlertTriangle
                            className="size-3 shrink-0 text-warning"
                            aria-label="Avertissement forcé"
                          />
                        )}
                      </span>
                      <span className="block truncate tabular-nums">
                        {s.startTime}–{s.endTime}
                        {s.roomName ? ` · ${s.roomName}` : ''}
                      </span>
                      {h > 44 && (
                        <span className="block truncate text-muted">
                          {s.className} · {s.teacherName}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {canDrag && (
        <p className="border-t border-line px-3 py-2 text-xs text-muted">
          Glissez une séance prévue pour la déplacer : le serveur vérifie les conflits avant
          d’enregistrer.
        </p>
      )}
    </div>
  );
}

// ─── Vue liste ────────────────────────────────────────────────────────────────

function ListView({
  sessions,
  onOpen,
}: {
  sessions: ScheduleSessionDto[];
  onOpen: (s: ScheduleSessionDto) => void;
}) {
  const days = [...new Set(sessions.map((s) => s.date))];
  return (
    <div className="space-y-4">
      {days.map((date) => (
        <section key={date}>
          <h3 className="mb-2 text-sm font-semibold text-navy first-letter:uppercase">
            {frDay(date, { year: 'numeric' })}
          </h3>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {sessions
              .filter((s) => s.date === date)
              .map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(s)}
                    className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-left text-sm hover:bg-surface/60"
                  >
                    <span className="w-24 font-medium tabular-nums text-navy max-sm:w-full">
                      {s.startTime}–{s.endTime}
                    </span>
                    <span className="min-w-40 flex-1 max-sm:w-full max-sm:flex-none">
                      <span className="font-medium text-navy">{s.subjectName}</span>
                      <span className="text-muted"> · {COURSE_TYPE_LABELS[s.courseType]}</span>
                    </span>
                    <span className="w-28 text-muted max-sm:w-auto">{s.className}</span>
                    <span className="w-40 text-muted max-sm:w-auto">{s.teacherName}</span>
                    <span className="w-24 text-muted max-sm:w-auto">
                      {s.roomName ?? 'Sans salle'}
                    </span>
                    <SessionStatusBadge status={s.status} />
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ─── Fiche d'une séance ────────────────────────────────────────────────────────

function SessionDetail({
  session: s,
  canManage,
  canComplete,
  onClose,
  onAction,
}: {
  session: ScheduleSessionDto;
  canManage: boolean;
  canComplete: boolean;
  onClose: () => void;
  onAction: (kind: 'move' | 'cancel' | 'complete' | 'endSeries') => void;
}) {
  const planned = s.status === 'planned';
  const started = new Date(s.startsAt) <= new Date();
  const rows: Array<[string, string]> = [
    ['Date', `${frDay(s.date, { year: 'numeric' })}, ${s.startTime}–${s.endTime}`],
    ['Classe', s.className],
    ['Enseignant', s.teacherName],
    ['Salle', s.roomName ?? 'Sans salle'],
    ['Type', COURSE_TYPE_LABELS[s.courseType]],
    [
      'Récurrence',
      s.seriesId
        ? s.isException
          ? 'Série (modifiée)'
          : 'Série hebdomadaire'
        : 'Séance ponctuelle',
    ],
  ];
  if (s.topic) rows.push(['Objet', s.topic]);
  if (s.cancelReason) rows.push(['Motif d’annulation', s.cancelReason]);

  return (
    <Dialog open onClose={onClose} title={`${s.subjectName} (${s.subjectCode})`}>
      <div className="space-y-4">
        <SessionStatusBadge status={s.status} />
        <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="text-navy first-letter:uppercase">{v}</dd>
            </div>
          ))}
        </dl>
        {s.warnings.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-navy">
              Avertissements forcés{s.overrideReason ? ` — motif : ${s.overrideReason}` : ''}
            </p>
            <ConflictList conflicts={s.warnings} />
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {planned && canManage && s.seriesId && (
            <Button variant="ghost" onClick={() => onAction('endSeries')}>
              Arrêter la série
            </Button>
          )}
          {planned && canManage && (
            <Button variant="danger" onClick={() => onAction('cancel')}>
              Annuler la séance
            </Button>
          )}
          {planned && canManage && (
            <Button variant="secondary" onClick={() => onAction('move')}>
              Modifier / déplacer
            </Button>
          )}
          {planned && canComplete && started && (
            <Button onClick={() => onAction('complete')}>Marquer faite</Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
