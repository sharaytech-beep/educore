'use client';

import type { PlatformStatsDto } from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import {
  Activity,
  ArrowRight,
  Banknote,
  Building2,
  GraduationCap,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { BarList, Donut, SeriesChart } from '@/components/reporting/charts';
import { DateDisplay } from '@/components/ui/display';
import { KpiCard } from '@/components/ui/kpi-card';
import { Card, EmptyState } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

type ServiceStatus = 'ok' | 'error';

/** Libellés des opérations les plus fréquentes du journal ; les autres gardent leur code. */
const ACTION_LABELS: Record<string, string> = {
  'auth.login.succeeded': 'Connexion réussie',
  'auth.login.failed': 'Connexion refusée',
  'auth.logout': 'Déconnexion',
  'auth.mfa.verified': 'Code de connexion validé',
  'auth.mfa.enabled': 'Double authentification activée',
  'auth.mfa.failed': 'Code de connexion erroné',
  'auth.mfa.code_sent': 'Code de connexion envoyé',
  'auth.password.changed': 'Mot de passe changé',
  'auth.password.reset': 'Mot de passe réinitialisé',
  'auth.institution.selected': 'Établissement choisi',
  'auth.session_revoked': 'Session fermée',
  'auth.sessions_revoked': 'Sessions fermées',
  'platform.institution.created': 'Établissement créé',
  'platform.institution.updated': 'Établissement modifié',
  'platform.institution.suspended': 'Établissement suspendu',
  'platform.institution.reactivated': 'Établissement réactivé',
  'platform.module.enabled': 'Module activé',
  'platform.module.disabled': 'Module désactivé',
  'platform.module.status_changed': 'Maintenance d’un module',
  'platform.plan.created': 'Offre créée',
  'platform.plan.updated': 'Offre modifiée',
  'platform.subscription.created': 'Abonnement créé',
  'platform.subscription.updated': 'Abonnement modifié',
  'platform.subscription_payment.created': 'Paiement d’abonnement',
  'platform.subscription_payment.cancelled': 'Paiement d’abonnement annulé',
};

const MONTH = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

/** « 2026-12 » → « déc. 26 ». */
function monthLabel(period: string): string {
  return MONTH.format(new Date(`${period}-01T00:00:00Z`));
}

/**
 * Tableau de bord de la plateforme : volumes agrégés seulement (aucune donnée personnelle ni contenu
 * d'établissement), lus en base par `/platform/stats`.
 */
export function PlatformDashboard({ stats: s }: { stats: PlatformStatsDto | null }) {
  const health = useApi<{ checks?: { database?: ServiceStatus; redis?: ServiceStatus } }>(
    '/health',
  );
  const plans = s
    ? [
        ...s.subscriptions.map((p) => ({ key: p.planName, label: p.planName, value: p.count })),
        ...(s.withoutSubscription
          ? [{ key: '__none', label: 'Sans abonnement', value: s.withoutSubscription }]
          : []),
      ]
    : [];
  const services: Array<[string, ServiceStatus | 'unknown']> = [
    // Toute réponse HTTP (503 : une dépendance est en panne) prouve que l'API tourne.
    [
      'API',
      health.data || (health.error && health.error.status > 0)
        ? 'ok'
        : health.error
          ? 'error'
          : 'unknown',
    ],
    ['Base de données', s?.health.database ?? 'unknown'],
    ['Files de tâches (Redis)', health.data?.checks?.redis ?? (health.error ? 'error' : 'unknown')],
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Établissements clients"
          value={s ? s.institutions.total : '…'}
          hint={
            s
              ? `${s.institutions.active} actif(s) · ${s.institutions.suspended} suspendu(s)`
              : undefined
          }
          icon={<Building2 className="size-5" />}
        />
        <KpiCard
          label="Étudiants"
          value={s ? s.usage.students.toLocaleString('fr-SN') : '…'}
          hint="Tous établissements confondus"
          icon={<GraduationCap className="size-5" />}
          tone="success"
        />
        <KpiCard
          label="Utilisateurs"
          value={s ? s.usage.users.toLocaleString('fr-SN') : '…'}
          hint={
            s
              ? `${s.usage.campuses} campus · ${s.usage.storageMb.toLocaleString('fr-SN')} Mo de fichiers`
              : undefined
          }
          icon={<Users className="size-5" />}
          tone="navy"
        />
        <KpiCard
          label="Encaissé cette année"
          value={s ? formatFcfa(s.paymentsThisYear) : '…'}
          hint="Paiements d’abonnement, hors annulés"
          icon={<Banknote className="size-5" />}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title="Évolution des établissements"
          description="Établissements clients en fin de mois, sur 12 mois."
          className="lg:col-span-2"
        >
          {s ? (
            <SeriesChart
              unit="count"
              chart="area"
              points={s.growth.map((g) => ({
                period: g.period,
                label: monthLabel(g.period),
                value: g.institutions,
              }))}
            />
          ) : (
            <div className="h-56" />
          )}
        </Card>
        <Card title="Répartition par offre" description="Abonnements en cours.">
          {plans.length ? (
            <Donut unit="count" rows={plans} stacked />
          ) : (
            <EmptyState title="Aucun établissement">
              Créez le premier établissement client.
            </EmptyState>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title="Étudiants par établissement"
          description="Les 8 plus grands établissements."
          className="lg:col-span-2"
        >
          {s && s.studentsByInstitution.length ? (
            <BarList
              unit="count"
              rows={s.studentsByInstitution.map((r) => ({
                key: r.id,
                label: r.name,
                value: r.students,
              }))}
            />
          ) : (
            <EmptyState title="Aucun étudiant">
              Les établissements n’ont pas encore inscrit d’étudiants.
            </EmptyState>
          )}
        </Card>
        <Card title="État de la plateforme">
          <ul className="divide-y divide-line text-sm">
            {services.map(([name, status]) => (
              <li key={name} className="flex items-center justify-between py-2.5">
                <span className="text-navy">{name}</span>
                <span className="flex items-center gap-2 text-xs font-medium text-muted">
                  <span
                    className={cn(
                      'size-2 rounded-full',
                      status === 'ok' ? 'bg-success' : status === 'error' ? 'bg-danger' : 'bg-line',
                    )}
                    aria-hidden
                  />
                  {status === 'ok' ? 'Opérationnel' : status === 'error' ? 'En panne' : '…'}
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between py-2.5">
              <span className="text-navy">Modules en maintenance</span>
              <Link
                href="/admin-plateforme/modules"
                className="text-xs font-semibold text-primary hover:underline"
              >
                {s ? s.modulesInMaintenance : '…'}
              </Link>
            </li>
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title="Encaissements d’abonnement"
          description="Par mois, sur 12 mois, hors paiements annulés."
          className="lg:col-span-2"
        >
          {s && s.revenue.every((r) => r.amount === 0) ? (
            <EmptyState title="Aucun encaissement sur 12 mois">
              Les paiements d’abonnement enregistrés sur la fiche d’un établissement apparaîtront
              ici.
            </EmptyState>
          ) : s ? (
            <SeriesChart
              unit="fcfa"
              chart="bar"
              points={s.revenue.map((r) => ({
                period: r.period,
                label: monthLabel(r.period),
                value: r.amount,
              }))}
            />
          ) : (
            <div className="h-56" />
          )}
        </Card>
        <Card
          title="Activité récente"
          actions={
            <Link
              href="/admin-plateforme/journal"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Journal <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          {s && s.recentSecurity.length ? (
            <ul className="space-y-3">
              {s.recentSecurity.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span
                    className={cn(
                      'mt-0.5 grid size-7 shrink-0 place-items-center rounded-full',
                      e.action.endsWith('failed')
                        ? 'bg-danger/10 text-danger'
                        : 'bg-primary-light text-primary',
                    )}
                    aria-hidden
                  >
                    {e.action.startsWith('auth.') ? (
                      <ShieldCheck className="size-3.5" />
                    ) : (
                      <Activity className="size-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium text-navy">
                      {ACTION_LABELS[e.action] ?? e.action}
                    </p>
                    <p className="truncate text-xs text-muted">
                      <DateDisplay value={e.at} withTime />
                      {e.actor ? ` · ${e.actor}` : ''}
                      {e.institution ? ` · ${e.institution}` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Aucune activité">Le journal de sécurité est vide.</EmptyState>
          )}
        </Card>
      </div>
    </div>
  );
}
