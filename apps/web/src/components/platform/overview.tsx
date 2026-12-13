'use client';

import type {
  PaginatedResult,
  PlanDto,
  PlatformInstitutionRow,
  PlatformStatsDto,
} from '@educore/validation';
import { SUBSCRIPTION_STATUS_LABELS } from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { Activity, Building2, GraduationCap, Plus, Search, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { KpiCard } from '@/components/ui/kpi-card';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Vue d'ensemble de la console : indicateurs agrégés (aucun contenu d'établissement) et établissements clients. */
export function PlatformOverview() {
  const stats = useApi<PlatformStatsDto>('/platform/stats');
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (search) params.set('q', search);
  if (status) params.set('status', status);
  const list = useApi<PaginatedResult<PlatformInstitutionRow>>(
    `/platform/institutions?${params.toString()}`,
  );

  const s = stats.data;
  return (
    <div className="space-y-6">
      {stats.error && !s ? (
        <LoadError message={stats.error.message} onRetry={stats.reload} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Établissements"
            value={s ? s.institutions.total : '…'}
            hint={
              s
                ? `${s.institutions.active} actif(s) · ${s.institutions.suspended} suspendu(s)`
                : undefined
            }
            icon={<Building2 className="size-5" />}
          />
          <KpiCard
            label="Étudiants (tous établissements)"
            value={s ? s.usage.students.toLocaleString('fr-SN') : '…'}
            hint={s ? `${s.usage.storageMb.toLocaleString('fr-SN')} Mo de fichiers` : undefined}
            icon={<GraduationCap className="size-5" />}
            tone="success"
          />
          <KpiCard
            label="Utilisateurs"
            value={s ? s.usage.users.toLocaleString('fr-SN') : '…'}
            hint={s ? `${s.usage.campuses} campus` : undefined}
            icon={<Users className="size-5" />}
            tone="navy"
          />
          <KpiCard
            label="Santé technique"
            value={s ? (s.health.database === 'ok' ? 'Normale' : 'Incident') : '…'}
            hint={
              s
                ? `${formatFcfa(s.paymentsThisYear)} encaissés cette année · ${s.modulesInMaintenance} module(s) en maintenance`
                : undefined
            }
            icon={<Activity className="size-5" />}
            tone={s && s.health.database !== 'ok' ? 'warning' : 'primary'}
          />
        </div>
      )}

      <Card
        title="Établissements clients"
        description={
          s
            ? `${s.withoutSubscription} établissement(s) sans abonnement : aucune limite ne leur est appliquée.`
            : undefined
        }
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            Nouvel établissement
          </Button>
        }
      >
        <form
          className="mb-4 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(q.trim());
          }}
        >
          <div className="w-72">
            <Field
              label="Rechercher"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nom de l’établissement"
              leading={<Search className="size-4" />}
            />
          </div>
          <FilterSelect
            label="Statut"
            value={status}
            onChange={(v) => {
              setPage(1);
              setStatus(v);
            }}
          >
            <option value="">Tous</option>
            <option value="active">Actifs</option>
            <option value="suspended">Suspendus</option>
          </FilterSelect>
        </form>

        {list.loading && !list.data ? (
          <Loading />
        ) : list.error && !list.data ? (
          <LoadError message={list.error.message} onRetry={list.reload} />
        ) : list.data && list.data.data.length === 0 ? (
          <EmptyState title="Aucun établissement">
            {search || status
              ? 'Aucun établissement ne correspond à ces critères.'
              : 'Créez le premier établissement client et invitez son directeur.'}
          </EmptyState>
        ) : list.data ? (
          <div className="space-y-4">
            <Table>
              <THead>
                <tr>
                  <Th>Établissement</Th>
                  <Th>Statut</Th>
                  <Th>Abonnement</Th>
                  <Th align="right">Étudiants</Th>
                  <Th align="right">Utilisateurs</Th>
                  <Th align="right">Stockage</Th>
                  <Th>Créé le</Th>
                </tr>
              </THead>
              <tbody>
                {list.data.data.map((i) => (
                  <Tr key={i.id}>
                    <Td>
                      <Link
                        href={`/admin-plateforme/etablissements/${i.id}`}
                        className="font-medium text-navy hover:text-primary hover:underline"
                      >
                        {i.name}
                      </Link>
                      <p className="text-xs text-muted">{i.slug}</p>
                    </Td>
                    <Td>
                      {i.status === 'active' ? (
                        <Badge tone="success">Actif</Badge>
                      ) : (
                        <Badge tone="danger">Suspendu</Badge>
                      )}
                    </Td>
                    <Td>
                      {i.subscription ? (
                        <span>
                          {i.subscription.planName}{' '}
                          <span className="text-xs text-muted">
                            · {SUBSCRIPTION_STATUS_LABELS[i.subscription.status]}
                            {i.subscription.endsOn && (
                              <>
                                {' '}
                                jusqu’au <DateDisplay value={i.subscription.endsOn} />
                              </>
                            )}
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted">Sans abonnement</span>
                      )}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {i.usage.students.toLocaleString('fr-SN')}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {i.usage.users.toLocaleString('fr-SN')}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {i.usage.storageMb.toLocaleString('fr-SN')} Mo
                    </Td>
                    <Td>
                      <DateDisplay value={i.createdAt} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={list.data.meta} onPage={setPage} unit="établissement(s)" />
          </div>
        ) : null}
      </Card>

      <CreateInstitutionDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function CreateInstitutionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const plans = useApi<PlanDto[]>(open ? '/platform/plans' : null);
  const [name, setName] = useState('');
  const [directorEmail, setDirectorEmail] = useState('');
  const [planId, setPlanId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const toast = useToast();
  const router = useRouter();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await apiFetch<{ id: string; invitationSent: boolean }>(
      '/platform/institutions',
      { body: { name, directorEmail, planId: planId || null } },
    );
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.data.invitationSent) toast.success('Établissement créé, invitation envoyée.');
    else
      toast.error(
        'Établissement créé, mais l’invitation n’est pas partie (e-mail indisponible). Renvoyez-la depuis sa fiche.',
      );
    router.push(`/admin-plateforme/etablissements/${result.data.id}`);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Nouvel établissement">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset disabled={saving} className="space-y-4">
          <Field
            label="Nom de l’établissement *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldError(error, 'name')}
          />
          <Field
            label="E-mail du directeur *"
            type="email"
            value={directorEmail}
            onChange={(e) => setDirectorEmail(e.target.value)}
            error={fieldError(error, 'directorEmail')}
            hint="Il reçoit une invitation pour créer son compte de Directeur général."
          />
          <SelectField
            label="Offre"
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
            error={fieldError(error, 'planId')}
            hint="Sans offre, l’établissement n’a aucune limite et tous les modules."
          >
            <option value="">Sans abonnement</option>
            {plans.data
              ?.filter((p) => p.isActive)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </SelectField>
        </fieldset>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Créer et inviter
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
