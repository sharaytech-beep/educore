import type {
  AcademicYearDto,
  AcademicYearOption,
  CampusDto,
  PaginatedResult,
} from '@educore/validation';
import { ACADEMIC_PERIOD_TYPE_LABELS } from '@educore/validation';
import { Building2, CalendarDays, DoorOpen, Network } from 'lucide-react';
import Link from 'next/link';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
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

const total = <T,>(r: { ok: boolean; data?: PaginatedResult<T> } & Record<string, unknown>) =>
  r.ok && r.data ? r.data.meta.total : null;

/**
 * Tableau de bord v1 : uniquement des indicateurs dont les données existent (CLAUDE.md §5.3).
 * Les cartes des modules suivants (effectifs, finances, présences…) s'ajouteront avec eux.
 */
export default async function DashboardPage() {
  const me = await requireMe();
  const canRead = me.permissions.includes('institution.settings.read');
  const hasInstitution = me.activeInstitution !== null;

  const [health, campuses, departments, rooms, options] = await Promise.all([
    getPlatformHealth(),
    canRead ? serverApi<PaginatedResult<CampusDto>>('/campuses?pageSize=1') : null,
    canRead ? serverApi<PaginatedResult<unknown>>('/departments?pageSize=1') : null,
    canRead ? serverApi<PaginatedResult<unknown>>('/rooms?pageSize=1') : null,
    hasInstitution
      ? serverApi<{ selected: AcademicYearOption | null; years: AcademicYearOption[] }>(
          '/academic-years/options',
        )
      : null,
  ]);
  const selected = options?.ok ? options.data.selected : null;
  const year =
    canRead && selected ? await serverApi<AcademicYearDto>(`/academic-years/${selected.id}`) : null;
  const today = new Date().toISOString().slice(0, 10);
  const periods = year?.ok ? year.data.periods.filter((p) => p.endDate >= today).slice(0, 4) : [];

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

      {canRead && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Année académique"
            value={selected?.name ?? '—'}
            hint={
              selected
                ? selected.isCurrent
                  ? 'Année courante'
                  : 'Année sélectionnée'
                : 'Aucune année créée'
            }
            icon={<CalendarDays className="size-5" />}
            href="/etablissement/annees"
          />
          <KpiCard
            label="Campus"
            value={campuses ? (total(campuses) ?? '—') : '—'}
            hint="actifs"
            tone="navy"
            icon={<Building2 className="size-5" />}
            href="/etablissement/campus"
          />
          <KpiCard
            label="Départements"
            value={departments ? (total(departments) ?? '—') : '—'}
            hint="actifs"
            tone="success"
            icon={<Network className="size-5" />}
            href="/etablissement/campus"
          />
          <KpiCard
            label="Salles"
            value={rooms ? (total(rooms) ?? '—') : '—'}
            hint="disponibles"
            tone="warning"
            icon={<DoorOpen className="size-5" />}
            href="/etablissement/salles"
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {canRead && (
          <Card
            title="Calendrier de l’année"
            description={
              year?.ok
                ? `${year.data.name} · du ${frDate(year.data.startDate)} au ${frDate(year.data.endDate)}`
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

        <Card title="État de la plateforme" className={canRead ? '' : 'lg:col-span-3'}>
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
    </div>
  );
}
