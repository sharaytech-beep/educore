import type { DashboardSummary } from '@educore/validation';
import { ACADEMIC_PERIOD_TYPE_LABELS, PORTAL_HOMES, type PortalMeDto } from '@educore/validation';
import { redirect } from 'next/navigation';
import {
  Activity,
  AlarmClock,
  BookOpen,
  Building2,
  CalendarDays,
  DoorOpen,
  GraduationCap,
  Layers,
  Percent,
  Users,
  Wallet,
} from 'lucide-react';
import { formatFcfa } from '@educore/shared';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import { DateDisplay } from '@/components/ui/display';
import { Card } from '@/components/ui/states';
import { getPlatformHealth, type ServiceStatus } from '@/lib/api';
import { requireMe, serverApi } from '@/lib/session';
import { cn } from '@/lib/utils';

const STATUS: Record<ServiceStatus, { label: string; tone: string }> = {
  ok: { label: 'Opérationnel', tone: 'bg-success' },
  error: { label: 'En panne', tone: 'bg-danger' },
  unreachable: { label: 'Injoignable', tone: 'bg-danger' },
};

function frDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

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

const KPI_ICONS: Record<string, ReactNode> = {
  campuses: <Building2 className="size-5" />,
  rooms: <DoorOpen className="size-5" />,
  users: <Users className="size-5" />,
  programs: <GraduationCap className="size-5" />,
  classes: <Layers className="size-5" />,
  subjects: <BookOpen className="size-5" />,
  'finance-collected-month': <Wallet className="size-5" />,
  'finance-outstanding': <AlarmClock className="size-5" />,
  'finance-recovery': <Percent className="size-5" />,
};
const KPI_TONES = ['navy', 'success', 'warning', 'primary'] as const;

/**
 * Tableau de bord v1 : uniquement des indicateurs dont les données existent (CLAUDE.md §5.3).
 * Les cartes des modules suivants (effectifs, finances, présences…) s'ajouteront avec eux.
 */
export default async function DashboardPage() {
  const me = await requireMe();
  // Étudiant, enseignant ou parent sans rôle de personnel : son portail est son accueil (module 17).
  if (me.activeInstitution?.access === 'member') {
    const portal = await serverApi<PortalMeDto>('/portal/me');
    const first = portal.ok ? portal.data.portals[0] : undefined;
    if (portal.ok && first && !portal.data.staff) redirect(PORTAL_HOMES[first]);
  }

  const canSummary = me.permissions.includes('dashboard.director.read');
  const [health, summaryResult] = await Promise.all([
    getPlatformHealth(),
    canSummary ? serverApi<DashboardSummary>('/dashboard/summary') : null,
  ]);
  const summary = summaryResult?.ok ? summaryResult.data : null;
  const year = summary?.academicYear ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const periods = year ? year.periods.filter((p) => p.endDate >= today).slice(0, 4) : [];

  const dateLabel = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Dakar',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-8">
      <PageHeader
        title={`${greeting()} ${me.user.firstName}`}
        description={
          me.activeInstitution
            ? `${me.activeInstitution.name} · ${dateLabel}`
            : me.user.isPlatformAdmin
              ? `Administration de la plateforme · ${dateLabel}`
              : 'Vous n’êtes rattaché(e) à aucun établissement pour le moment.'
        }
      />

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Année académique"
            value={year?.name ?? '—'}
            hint={
              year
                ? year.isCurrent
                  ? 'Année courante'
                  : 'Année sélectionnée'
                : 'Aucune année créée'
            }
            icon={<CalendarDays className="size-5" />}
            href="/etablissement/annees"
          />
          {summary.kpis.map((kpi, i) => (
            <KpiCard
              key={kpi.key}
              label={kpi.label}
              value={
                kpi.unit === 'fcfa'
                  ? formatFcfa(kpi.value)
                  : kpi.unit === 'percent'
                    ? `${kpi.value.toLocaleString('fr-SN')} %`
                    : kpi.value.toLocaleString('fr-SN')
              }
              hint={kpi.hint ?? undefined}
              tone={KPI_TONES[i % KPI_TONES.length]}
              icon={KPI_ICONS[kpi.key] ?? <Activity className="size-5" />}
              href={kpi.href ?? undefined}
            />
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {summary && (
          <Card
            title="Calendrier de l’année"
            description={
              year
                ? `${year.name} · du ${frDate(year.startDate)} au ${frDate(year.endDate)}`
                : undefined
            }
            className="lg:col-span-2"
            actions={
              <Link
                href="/etablissement/annees"
                className="text-sm font-medium text-primary hover:underline"
              >
                Gérer
              </Link>
            }
          >
            {periods.length === 0 ? (
              <p className="text-sm text-muted">Aucune période à venir.</p>
            ) : (
              <ol className="space-y-3">
                {periods.map((p) => {
                  const ongoing = p.startDate <= today && today <= p.endDate;
                  return (
                    <li
                      key={p.id}
                      className="flex items-center gap-4 rounded-lg border border-line p-3"
                    >
                      <div className="flex w-14 shrink-0 flex-col items-center rounded-md bg-primary-light py-1.5 text-primary">
                        <span className="text-[10px] font-semibold uppercase">
                          {new Intl.DateTimeFormat('fr-FR', {
                            month: 'short',
                            timeZone: 'UTC',
                          }).format(new Date(`${p.startDate}T00:00:00Z`))}
                        </span>
                        <span className="text-lg font-semibold leading-none">
                          {p.startDate.slice(8, 10)}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-navy">{p.name}</p>
                        <p className="text-xs text-muted">
                          {ACADEMIC_PERIOD_TYPE_LABELS[p.type]} · du {frDate(p.startDate)} au{' '}
                          {frDate(p.endDate)}
                        </p>
                      </div>
                      {ongoing && (
                        <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
                          En cours
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        )}

        <Card title="État de la plateforme" className={summary ? '' : 'lg:col-span-3'}>
          <ul className="divide-y divide-line text-sm">
            {(
              [
                ['API', health.api],
                ['Base de données', health.database],
                ['Files de tâches (Redis)', health.redis],
              ] as const
            ).map(([name, status]) => (
              <li key={name} className="flex items-center justify-between py-3">
                <span className="text-navy">{name}</span>
                <span className="flex items-center gap-2 text-xs font-medium text-muted">
                  <span className={cn('size-2 rounded-full', STATUS[status].tone)} />
                  {STATUS[status].label}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {summary && (summary.breakdowns.length > 0 || summary.recentActivity.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-3">
          {summary.breakdowns.map((b) => {
            const max = Math.max(...b.rows.map((r) => r.value), 1);
            return (
              <Card key={b.key} title={b.label}>
                <ul className="space-y-2.5">
                  {b.rows.map((r) => (
                    <li key={r.label}>
                      <div className="flex justify-between text-sm">
                        <span className="truncate text-navy">{r.label}</span>
                        <span className="font-medium tabular-nums text-navy">
                          {r.value.toLocaleString('fr-SN')}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-surface">
                        <div
                          className="h-1.5 rounded-full bg-primary"
                          style={{ width: `${(r.value / max) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
          {summary.recentActivity.length > 0 && (
            <Card
              title="Dernières opérations"
              className="lg:col-span-2"
              actions={
                <Link
                  href="/journal-audit"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Tout le journal
                </Link>
              }
            >
              <ul className="divide-y divide-line">
                {summary.recentActivity.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-navy">{a.label}</span>
                      <span className="block text-xs text-muted">{a.actor ?? 'Système'}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">
                      <DateDisplay value={a.createdAt} withTime />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
