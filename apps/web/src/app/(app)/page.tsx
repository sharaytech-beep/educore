import { PORTAL_HOMES, type PortalMeDto } from '@educore/validation';
import { redirect } from 'next/navigation';
import { DashboardBoard } from '@/components/reporting/dashboard';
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

/**
 * Tableau de bord principal (PRD §5, modules 05 et 18) : cartes personnalisables lues en base selon les droits
 * de l'utilisateur ; l'étudiant, l'enseignant ou le parent sans rôle de personnel est envoyé vers son portail.
 */
export default async function DashboardPage() {
  const me = await requireMe();
  // Super Admin hors établissement : son tableau de bord est celui de la plateforme.
  if (!me.activeInstitution && me.user.isPlatformAdmin) redirect('/admin-plateforme');
  if (me.activeInstitution?.access === 'member') {
    const portal = await serverApi<PortalMeDto>('/portal/me');
    const first = portal.ok ? portal.data.portals[0] : undefined;
    if (portal.ok && first && !portal.data.staff) redirect(PORTAL_HOMES[first]);
  }
  const health = await getPlatformHealth();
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

      {me.activeInstitution && <DashboardBoard />}

      <Card title="État de la plateforme">
        <ul className="grid gap-x-8 text-sm sm:grid-cols-3">
          {(
            [
              ['API', health.api],
              ['Base de données', health.database],
              ['Files de tâches (Redis)', health.redis],
            ] as const
          ).map(([name, status]) => (
            <li key={name} className="flex items-center justify-between py-2">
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
  );
}
