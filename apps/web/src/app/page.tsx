import { getPlatformHealth, type ServiceStatus } from '@/lib/api';
import { cn } from '@/lib/utils';

// Page rendue à chaque requête : l'état affiché est toujours celui du moment.
export const dynamic = 'force-dynamic';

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
 * Accueil provisoire (module 00) : présente la plateforme et l'état réel de ses services.
 * La page de connexion et le tableau de bord arrivent aux modules 01 et 05.
 */
export default async function HomePage() {
  const health = await getPlatformHealth();

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg bg-white p-8 shadow-sm ring-1 ring-black/5">
        <p className="text-sm font-semibold tracking-widest text-primary">EDUCORE</p>
        <h1 className="mt-2 text-2xl font-semibold text-navy">
          Gestion d&apos;établissements universitaires et professionnels
        </h1>
        <p className="mt-2 text-sm text-muted">
          Admissions, scolarité, pédagogie, examens, finances et portails, sur une plateforme
          unique.
        </p>

        <h2 className="mt-8 text-sm font-medium text-muted">État de la plateforme</h2>
        <ul className="mt-2 divide-y divide-border">
          <StatusRow name="API" status={health.api} />
          <StatusRow name="Base de données" status={health.database} />
          <StatusRow name="Files de tâches (Redis)" status={health.redis} />
        </ul>
      </div>
    </main>
  );
}
