'use client';

import {
  ASSESSMENT_STATUS_LABELS,
  type AssessmentDto,
  type AssignmentDto,
  type AttendanceCourseDto,
  type GuardianRights,
  type NotificationDto,
  type PaginatedResult,
  type PortalStudentDto,
  type ScheduleSessionDto,
  type StudentAttendanceDto,
  type StudentFinanceDto,
  type StudentGradesDto,
} from '@educore/validation';
import {
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  FileText,
  GraduationCap,
  PenLine,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useMe } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { DateDisplay, MoneyDisplay } from '@/components/ui/display';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { addDays, dayLabel, SessionCard, todayDakar } from './agenda';
import { usePortal } from './shell';

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Africa/Dakar',
      hour: 'numeric',
      hour12: false,
    }).format(new Date()),
  );
  return hour < 18 ? 'Bonjour' : 'Bonsoir';
}

function Greeting({ subtitle }: { subtitle?: ReactNode }) {
  const me = useMe();
  return (
    <div className="mb-5">
      <h1 className="text-2xl font-semibold tracking-tight text-navy">
        {greeting()} {me.user.firstName}
      </h1>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </div>
  );
}

/** Bloc du tableau de bord : titre, lien « Tout voir », contenu. */
function Block({
  title,
  icon,
  href,
  children,
}: {
  title: string;
  icon: ReactNode;
  href?: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-navy">
          <span className="text-primary">{icon}</span>
          {title}
        </h2>
        {href && (
          <Link
            href={href}
            className="inline-flex items-center text-xs font-medium text-primary hover:underline"
          >
            Tout voir <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
      {children}
    </Card>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-muted">{children}</p>;
}

/** Raccourci rond du haut de l'accueil sur téléphone, comme dans les applications. */
function QuickAction({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="app-press flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center text-[11px] leading-tight font-medium text-navy"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-white text-primary shadow-card ring-1 ring-line">
        {icon}
      </span>
      {label}
    </Link>
  );
}

const STUDENT_SHORTCUTS = [
  { href: '/etudiant/cours', icon: BookOpen, label: 'Cours' },
  { href: '/etudiant/absences', icon: ClipboardCheck, label: 'Justifier' },
  { href: '/etudiant/documents', icon: FileText, label: 'Documents' },
  { href: '/etudiant/finances', icon: Wallet, label: 'Payer' },
  { href: '/etudiant/notes', icon: GraduationCap, label: 'Bulletins' },
  { href: '/etudiant/profil', icon: UserRound, label: 'Profil' },
];

function Tile({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-white p-3 text-center text-xs font-medium text-navy shadow-card transition hover:border-primary/40"
    >
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary-light text-primary">
        {icon}
      </span>
      {label}
    </Link>
  );
}

// ─── Blocs d'un étudiant (portail étudiant, et parent par enfant) ──────────────

function NextCourses({ studentId, href }: { studentId: string; href?: string }) {
  const today = todayDakar();
  const { data, error, loading } = useApi<ScheduleSessionDto[]>(
    `/schedule-sessions?studentId=${studentId}&from=${today}&to=${addDays(today, 7)}`,
  );
  const now = new Date().toISOString();
  const next = (data ?? []).filter((s) => s.endsAt >= now).slice(0, 3);
  return (
    <Block title="Prochains cours" icon={<CalendarDays className="size-4" />} href={href}>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <Quiet>{error.message}</Quiet>
      ) : next.length === 0 ? (
        <Quiet>Aucun cours dans les 7 prochains jours.</Quiet>
      ) : (
        <div className="space-y-2">
          {next.map((s) => (
            <div key={s.id}>
              <p className="mb-1 text-xs font-medium capitalize text-muted">{dayLabel(s.date)}</p>
              <SessionCard session={s} show="teacher" />
            </div>
          ))}
        </div>
      )}
    </Block>
  );
}

function LatestGrades({ studentId, href }: { studentId: string; href: string }) {
  const { data, error, loading } = useApi<StudentGradesDto>(`/students/${studentId}/grades`);
  const lines = [
    ...(data?.subjects ?? []).flatMap((s) => s.grades.map((g) => ({ ...g, name: s.subjectName }))),
    ...(data?.units ?? []).flatMap((u) => u.grades.map((g) => ({ ...g, name: u.unitName }))),
  ]
    .filter((g) => g.state !== null)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    .slice(0, 4);
  return (
    <Block title="Dernières notes publiées" icon={<GraduationCap className="size-4" />} href={href}>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <Quiet>{error.message}</Quiet>
      ) : lines.length === 0 ? (
        <Quiet>Aucune note publiée pour le moment.</Quiet>
      ) : (
        <ul className="divide-y divide-line">
          {lines.map((g) => (
            <li key={g.assessmentId} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-navy">{g.name}</p>
                <p className="truncate text-xs text-muted">
                  {g.title}
                  {g.date ? ' · ' : ''}
                  {g.date && <DateDisplay value={g.date} />}
                </p>
              </div>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-semibold tabular-nums text-navy">
                  {g.state === 'graded'
                    ? (g.value ?? g.levelCode ?? '—')
                    : g.state === 'absent'
                      ? 'Absent'
                      : 'Dispensé'}
                </span>
                {g.state === 'graded' && (
                  <span className="block text-[11px] text-muted">{g.scaleLabel}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function AttendanceBlock({ studentId, href }: { studentId: string; href: string }) {
  const { data, error, loading } = useApi<StudentAttendanceDto>(
    `/students/${studentId}/attendance`,
  );
  const t = data?.totals;
  return (
    <Block title="Absences" icon={<ClipboardCheck className="size-4" />} href={href}>
      {loading && !data ? (
        <Loading />
      ) : error || !t ? (
        <Quiet>{error?.message ?? '—'}</Quiet>
      ) : (
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Absences" value={t.absent} />
          <Stat
            label="Non justifiées"
            value={t.unjustifiedAbsences}
            warn={t.unjustifiedAbsences > 0}
          />
          <Stat label="Retards" value={t.late} />
        </div>
      )}
    </Block>
  );
}

function Stat({ label, value, warn }: { label: string; value: ReactNode; warn?: boolean }) {
  return (
    <div className="rounded-lg bg-surface px-2 py-2.5">
      <p className={cn('text-lg font-semibold tabular-nums', warn ? 'text-danger' : 'text-navy')}>
        {value}
      </p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}

function FinanceBlock({ studentId, href }: { studentId: string; href: string }) {
  const { data, error, loading } = useApi<StudentFinanceDto>(`/students/${studentId}/finances`);
  return (
    <Block title="Situation financière" icon={<Wallet className="size-4" />} href={href}>
      {loading && !data ? (
        <Loading />
      ) : error || !data ? (
        <Quiet>{error?.message ?? '—'}</Quiet>
      ) : (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-muted">Reste à payer</span>
            <span className="text-xl font-semibold text-navy">
              <MoneyDisplay amount={data.balance} />
            </span>
          </div>
          {data.overdue > 0 ? (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
              Dont <MoneyDisplay amount={data.overdue} /> en retard.
            </p>
          ) : data.balance > 0 ? (
            <p className="text-xs text-muted">Aucune échéance en retard.</p>
          ) : (
            <p className="text-xs text-success">Vous êtes à jour de vos paiements.</p>
          )}
        </div>
      )}
    </Block>
  );
}

function NotificationsBlock() {
  const { data } = useApi<PaginatedResult<NotificationDto>>('/notifications?pageSize=3');
  const items = data?.data ?? [];
  if (items.length === 0) return null;
  return (
    <Block title="Notifications" icon={<Bell className="size-4" />}>
      <ul className="divide-y divide-line">
        {items.map((n) => {
          const body = (
            <>
              <p className={cn('text-sm', n.readAt ? 'text-navy' : 'font-semibold text-navy')}>
                {n.title}
              </p>
              <p className="text-xs text-muted">
                <DateDisplay value={n.createdAt} withTime />
              </p>
            </>
          );
          return (
            <li key={n.id} className="py-2">
              {n.link ? (
                <Link href={n.link} className="block hover:text-primary">
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </Block>
  );
}

function Placement({ student }: { student: PortalStudentDto }) {
  const e = student.enrollment;
  return (
    <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-navy via-navy to-primary p-4 text-white">
      <span
        className="pointer-events-none absolute -top-10 -right-8 size-32 rounded-full bg-white/10"
        aria-hidden
      />
      <span
        className="pointer-events-none absolute -right-4 -bottom-12 size-24 rounded-full bg-white/5"
        aria-hidden
      />
      <p className="text-xs uppercase tracking-wide text-white/60">Matricule {student.matricule}</p>
      {e ? (
        <>
          <p className="mt-1 text-lg font-semibold">{e.programName}</p>
          <p className="text-sm text-white/80">
            {e.levelName}
            {e.className ? ` · ${e.className}` : ''} · {e.academicYearName}
          </p>
        </>
      ) : (
        <p className="mt-1 text-sm text-white/80">Aucune inscription active.</p>
      )}
    </Card>
  );
}

// ─── Portail étudiant ──────────────────────────────────────────────────────────

export function StudentHome() {
  const { me } = usePortal();
  const student = me.student;
  if (!student) {
    return (
      <EmptyState title="Aucun dossier étudiant lié à votre compte">
        Rapprochez-vous de la scolarité.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-4">
      <Greeting />
      <Placement student={student} />
      {/* Téléphone : raccourcis en haut, à portée de pouce ; ils défilent de côté si l'écran est étroit. */}
      <div
        className="-mx-4 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:none] md:hidden"
        data-no-pull
      >
        {STUDENT_SHORTCUTS.map(({ href, icon: Icon, label }) => (
          <QuickAction key={href} href={href} icon={<Icon className="size-5" />} label={label} />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <NextCourses studentId={student.id} href="/etudiant/emploi-du-temps" />
        <LatestGrades studentId={student.id} href="/etudiant/notes" />
        <AttendanceBlock studentId={student.id} href="/etudiant/absences" />
        <FinanceBlock studentId={student.id} href="/etudiant/finances" />
      </div>
      <NotificationsBlock />
      <div className="hidden grid-cols-6 gap-3 md:grid">
        <Tile href="/etudiant/cours" icon={<BookOpen className="size-5" />} label="Cours" />
        <Tile
          href="/etudiant/absences"
          icon={<ClipboardCheck className="size-5" />}
          label="Justifier"
        />
        <Tile href="/etudiant/documents" icon={<FileText className="size-5" />} label="Documents" />
        <Tile href="/etudiant/finances" icon={<Wallet className="size-5" />} label="Payer" />
        <Tile
          href="/etudiant/notes"
          icon={<GraduationCap className="size-5" />}
          label="Bulletins"
        />
        <Tile href="/etudiant/profil" icon={<UserRound className="size-5" />} label="Profil" />
      </div>
    </div>
  );
}

// ─── Portail parent ────────────────────────────────────────────────────────────

function ChildCard({ child }: { child: PortalStudentDto & { rights: GuardianRights } }) {
  const q = `?enfant=${child.id}`;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-navy">
        {child.firstName} {child.lastName}
      </h2>
      <Placement student={child} />
      <div className="grid gap-4 md:grid-cols-2">
        {child.rights.results && <LatestGrades studentId={child.id} href={`/parent/notes${q}`} />}
        {child.rights.attendance && (
          <AttendanceBlock studentId={child.id} href={`/parent/absences${q}`} />
        )}
        {child.rights.finance && (
          <FinanceBlock studentId={child.id} href={`/parent/finances${q}`} />
        )}
      </div>
      {!child.rights.results && !child.rights.attendance && !child.rights.finance && (
        <p className="text-sm text-muted">
          Votre lien avec {child.firstName} ne donne accès ni aux notes, ni aux absences, ni aux
          finances.
        </p>
      )}
    </section>
  );
}

export function GuardianHome() {
  const { me } = usePortal();
  if (me.children.length === 0) {
    return (
      <EmptyState title="Aucun enfant lié à votre compte">
        Rapprochez-vous de la scolarité de l’établissement.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-6">
      <Greeting
        subtitle={
          me.children.length > 1
            ? `${me.children.length} enfants suivis`
            : `Suivi de ${me.children[0]!.firstName}`
        }
      />
      {me.children.map((c) => (
        <ChildCard key={c.id} child={c} />
      ))}
      <NotificationsBlock />
    </div>
  );
}

// ─── Portail enseignant ────────────────────────────────────────────────────────

function TodayCourses() {
  const { data, error, loading, reload } = useApi<AttendanceCourseDto[]>('/attendance/my-courses');
  return (
    <Block
      title="Cours du jour"
      icon={<CalendarDays className="size-4" />}
      href="/enseignant/emploi-du-temps"
    >
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (data ?? []).length === 0 ? (
        <Quiet>Aucun cours aujourd’hui.</Quiet>
      ) : (
        <ul className="space-y-2">
          {(data ?? []).map((c) => (
            <li key={c.session.id}>
              <Link
                href={`/enseignant/appel/${c.session.id}`}
                className="flex items-center gap-3 rounded-lg border border-line p-3 transition hover:border-primary/40"
              >
                <div className="w-12 shrink-0 text-center text-sm font-semibold tabular-nums">
                  {c.session.startTime}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-navy">{c.session.subjectName}</p>
                  <p className="truncate text-xs text-muted">
                    {c.session.className}
                    {c.session.roomName ? ` · ${c.session.roomName}` : ''}
                  </p>
                </div>
                {c.takenAt ? (
                  <Badge tone="success">Appel fait</Badge>
                ) : (
                  <Badge tone="warning">Faire l’appel</Badge>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function GradesToEnter() {
  const { data, error, loading } = useApi<PaginatedResult<AssessmentDto>>(
    '/assessments?mine=true&status=open&pageSize=20&sort=date',
  );
  const today = todayDakar();
  const rows = data?.data ?? [];
  return (
    <Block title="Notes à saisir" icon={<PenLine className="size-4" />}>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <Quiet>{error.message}</Quiet>
      ) : rows.length === 0 ? (
        <Quiet>Aucune évaluation ouverte à la saisie.</Quiet>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((a) => (
            <li key={a.id}>
              <Link
                href={`/enseignant/notes/${a.id}`}
                className="flex items-center justify-between gap-3 py-2 hover:text-primary"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-navy">{a.title}</p>
                  <p className="truncate text-xs text-muted">
                    {a.subjectName} · {a.className}
                    {a.date && (a.date >= today ? ' · à venir' : '')}
                  </p>
                </div>
                <span className="shrink-0 text-xs tabular-nums text-muted">
                  {a.graded}/{a.headcount}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function UpcomingAssessments() {
  const today = todayDakar();
  const { data } = useApi<PaginatedResult<AssessmentDto>>(
    '/assessments?mine=true&pageSize=50&sort=date',
  );
  const rows = (data?.data ?? [])
    .filter((a) => a.date && a.date >= today && a.status !== 'validated')
    .slice(0, 5);
  if (rows.length === 0) return null;
  return (
    <Block title="Évaluations et examens à venir" icon={<GraduationCap className="size-4" />}>
      <ul className="divide-y divide-line">
        {rows.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-navy">{a.title}</p>
              <p className="truncate text-xs text-muted">
                {a.subjectName} · {a.className}
              </p>
            </div>
            <div className="shrink-0 text-right text-xs text-muted">
              <DateDisplay value={a.date} />
              <p>{ASSESSMENT_STATUS_LABELS[a.status]}</p>
            </div>
          </li>
        ))}
      </ul>
    </Block>
  );
}

function MyClasses({ teacherId }: { teacherId: string }) {
  const { data } = useApi<PaginatedResult<AssignmentDto>>(
    `/teaching-assignments?teacherId=${teacherId}&pageSize=100`,
  );
  const rows = data?.data ?? [];
  const classes = [...new Set(rows.map((r) => r.className))];
  return (
    <Block
      title="Mes classes et matières"
      icon={<Users className="size-4" />}
      href="/enseignant/classes"
    >
      {rows.length === 0 ? (
        <Quiet>Aucune affectation en cours.</Quiet>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted">
            {classes.length} classe{classes.length > 1 ? 's' : ''} · {rows.length} matière
            {rows.length > 1 ? 's' : ''}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {rows.slice(0, 8).map((r) => (
              <Badge key={r.id} tone="info">
                {r.subjectName} · {r.className}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </Block>
  );
}

export function TeacherHome() {
  const { me } = usePortal();
  if (!me.teacher) {
    return (
      <EmptyState title="Aucun profil enseignant lié à votre compte">
        Rapprochez-vous de la direction des études.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-4">
      <Greeting
        subtitle={new Date().toLocaleDateString('fr-SN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'Africa/Dakar',
        })}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <TodayCourses />
        <GradesToEnter />
        <MyClasses teacherId={me.teacher.id} />
        <UpcomingAssessments />
      </div>
      <NotificationsBlock />
    </div>
  );
}
