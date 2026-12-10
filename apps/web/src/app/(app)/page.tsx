import { AccountSecurity } from '@/components/auth/account-security';
import { getPlatformHealth, type ServiceStatus } from '@/lib/api';
import { requireMe } from '@/lib/session';
import { cn } from '@/lib/utils';

const LABELS: Record<ServiceStatus, string> = {
  ok: 'Opérationnel',
  error: 'En panne',
  unreachable: 'Injoignable',
};

function StatusRow({ name, status }: { name: string; status: ServiceStatus }) {
  return (
    <li className="flex items-center justify-between py-3">
      <span className="text-navy">{name}</span>
      <span
        className={cn(
          'inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium',
          status === 'ok' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger',
        )}
      >
        <span className={cn('size-2 rounded-full', status === 'ok' ? 'bg-success' : 'bg-danger')} />
        {LABELS[status]}
      </span>
    </li>
  );
}

/**
 * Accueil de l'espace connecté. Le tableau de bord par rôle arrive au module 05 ;
 * en attendant, seules des données réelles sont affichées : la session et l'état des services.
 */
export default async function HomePage() {
  const [me, health] = await Promise.all([requireMe(), getPlatformHealth()]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-navy">Bonjour {me.user.firstName}</h1>
        <p className="mt-1 text-sm text-muted">
          {me.activeInstitution
            ? `Vous travaillez dans ${me.activeInstitution.name}.`
            : me.user.isPlatformAdmin
              ? 'Vous êtes connecté(e) en tant que Super Admin de la plateforme.'
              : 'Vous n’êtes rattaché(e) à aucun établissement pour le moment.'}
        </p>
      </div>

      <AccountSecurity />

      <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-black/5">
        <h2 className="text-lg font-semibold text-navy">État de la plateforme</h2>
        <ul className="mt-2 divide-y divide-border">
          <StatusRow name="API" status={health.api} />
          <StatusRow name="Base de données" status={health.database} />
          <StatusRow name="Files de tâches (Redis)" status={health.redis} />
        </ul>
      </section>
    </div>
  );
}
