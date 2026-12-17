import { HttpStatus, Injectable } from '@nestjs/common';
import {
  activationBlockers,
  isModuleCode,
  MODULE_CATALOG,
  parentModule,
  type ModuleCode,
} from '@educore/shared';
import type {
  CreatePlatformInstitutionInput,
  ListQuery,
  PaginatedResult,
  PlatformInstitutionDetail,
  PlatformInstitutionListQuery,
  PlatformInstitutionModuleDto,
  PlatformInstitutionRow,
  PlatformModuleDto,
  PlatformStatsDto,
  SecurityLogRow,
  SubscriptionStatus,
  UsageDto,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { InvitationService } from '../../core/auth/invitation.service';
import { withTenant } from '../../core/context/request-context';
import { PrismaService } from '../../core/database/prisma.service';
import { ApiException } from '../../core/errors/api-exception';
import { PlansRepository, type UsageRow } from '../../core/plans/plans.repository';
import { currentUserId, notFound, paginated, skipTake, toIsoDate } from '../../core/common';
import { PlatformRepository } from './platform.repository';
import { SubscriptionsService } from './subscriptions.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function usageDto(row: UsageRow | undefined): UsageDto {
  return {
    students: Number(row?.students ?? 0),
    users: Number(row?.users ?? 0),
    campuses: Number(row?.campuses ?? 0),
    storageMb: Math.ceil(Number(row?.storage_bytes ?? 0) / 1024 / 1024),
  };
}

/** Module géré par la console : connu du registre, et entier. */
const isPlatformModule = (code: string): code is ModuleCode =>
  isModuleCode(code) && parentModule(code) === null;

/**
 * Console du Super Admin (module 19, PRD §3.1, §6.4) : établissements, registre et activation des modules,
 * statistiques sans contenu confidentiel, journal de plateforme. Le Super Admin ne lit jamais les données d'un
 * établissement : seulement des volumes (fonction educore_institution_usage) et l'état des modules.
 */
/** Les `count` derniers mois (AAAA-MM, fuseau UTC), du plus ancien au mois courant. */
export function lastMonths(count: number, now = new Date()): string[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

@Injectable()
export class PlatformService {
  constructor(
    private readonly repository: PlatformRepository,
    private readonly plansRepository: PlansRepository,
    private readonly subscriptions: SubscriptionsService,
    private readonly invitations: InvitationService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  // ─── Établissements ───

  async listInstitutions(
    query: PlatformInstitutionListQuery,
  ): Promise<PaginatedResult<PlatformInstitutionRow>> {
    const { skip, take } = skipTake(query);
    const { rows, total } = await this.repository.listInstitutions(
      {
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { slug: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      skip,
      take,
    );
    const ids = rows.map((r) => r.id);
    const [usage, current] = await Promise.all([
      this.plansRepository.usage(),
      this.repository.currentSubscriptions(ids),
    ]);
    const usageBy = new Map(usage.map((u) => [u.institution_id, u]));
    const subBy = new Map(current.map((s) => [s.institutionId, s]));
    return paginated(
      rows.map((r) => {
        const sub = subBy.get(r.id);
        return {
          id: r.id,
          name: r.name,
          slug: r.slug,
          status: r.status,
          createdAt: r.createdAt.toISOString(),
          usage: usageDto(usageBy.get(r.id)),
          subscription: sub
            ? {
                planName: sub.plan.name,
                status: sub.status as SubscriptionStatus,
                endsOn: sub.endsOn ? toIsoDate(sub.endsOn) : null,
              }
            : null,
        };
      }),
      total,
      query,
    );
  }

  async institution(id: string): Promise<PlatformInstitutionDetail> {
    const row = await this.repository.findInstitution(id);
    if (!row) throw notFound('Établissement introuvable.');
    const [[usage], subscriptions, current] = await Promise.all([
      this.plansRepository.usage(id),
      this.subscriptions.listFor(id),
      this.plansRepository.currentSubscription(id),
    ]);
    const { modules, directors } = await withTenant(id, async () => {
      const [mods, dirs, pending] = await Promise.all([
        this.institutionModules(id),
        this.repository.directors(),
        this.repository.pendingDirectorInvitations(),
      ]);
      return {
        modules: mods,
        directors: [
          ...dirs.map((d) => ({
            email: d.user.email,
            name: `${d.user.firstName} ${d.user.lastName}`.trim(),
            status: d.user.memberships[0]?.status ?? 'active',
          })),
          ...pending.map((p) => ({ email: p.email, name: '', status: 'invited' })),
        ],
      };
    });
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      usage: usageDto(usage),
      subscription: current
        ? {
            planName: current.plan.name,
            status: current.status as SubscriptionStatus,
            endsOn: current.endsOn ? toIsoDate(current.endsOn) : null,
          }
        : null,
      limits: current
        ? {
            maxStudents: current.plan.maxStudents,
            maxCampuses: current.plan.maxCampuses,
            maxUsers: current.plan.maxUsers,
            maxStorageMb: current.plan.maxStorageMb,
          }
        : null,
      directors,
      modules,
      subscriptions,
    };
  }

  /**
   * Crée l'établissement, ses rôles par défaut, et invite son premier Directeur général par e-mail. Si l'e-mail ne
   * part pas, l'établissement reste créé : l'invitation se relance depuis sa fiche.
   */
  async createInstitution(
    input: CreatePlatformInstitutionInput,
  ): Promise<{ id: string; invitationSent: boolean }> {
    const slug = slugify(input.name);
    if (!slug) throw new ApiException(HttpStatus.BAD_REQUEST, 'INVALID_NAME', 'Nom invalide.');
    if (await this.repository.slugExists(slug)) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INSTITUTION_EXISTS',
        'Un établissement porte déjà ce nom.',
      );
    }
    const institution = await this.repository.createInstitution(input.name, slug);
    await withTenant(institution.id, () => this.repository.provisionRoles(institution.id));
    await this.audit.log({
      action: 'platform.institution.created',
      entity: 'institution',
      entityId: institution.id,
      institutionId: null,
      after: { name: input.name, slug, directorEmail: input.directorEmail },
    });
    if (input.planId) {
      await this.subscriptions.subscribe(institution.id, {
        planId: input.planId,
        status: 'active',
        startsOn: toIsoDate(new Date()),
        endsOn: null,
        extraModules: [],
        notes: null,
      });
    }
    let invitationSent = true;
    try {
      await this.inviteDirector(institution.id, input.directorEmail);
    } catch (error) {
      if (!(error instanceof ApiException) || error.code !== 'MAIL_UNAVAILABLE') throw error;
      invitationSent = false;
    }
    return { id: institution.id, invitationSent };
  }

  async inviteDirector(institutionId: string, email: string): Promise<void> {
    if (!(await this.repository.findInstitution(institutionId))) {
      throw notFound('Établissement introuvable.');
    }
    await withTenant(institutionId, async () => {
      const role = await this.repository.directorRoleId();
      if (!role) throw notFound('Rôle « Directeur général » introuvable.');
      await this.invitations.create(
        { email, roleId: role.id, scopeType: 'institution', scopeId: null },
        { trusted: true },
      );
    });
  }

  async rename(id: string, name: string): Promise<void> {
    const row = await this.repository.findInstitution(id);
    if (!row) throw notFound('Établissement introuvable.');
    await this.repository.updateInstitution(id, { name });
    await this.audit.log({
      action: 'platform.institution.updated',
      entity: 'institution',
      entityId: id,
      institutionId: null,
      before: { name: row.name },
      after: { name },
    });
  }

  /** Suspension : plus personne ne peut entrer dans l'établissement ; aucune donnée n'est touchée. */
  async setSuspended(id: string, suspended: boolean, reason?: string): Promise<void> {
    const row = await this.repository.findInstitution(id);
    if (!row) throw notFound('Établissement introuvable.');
    const status = suspended ? 'suspended' : 'active';
    if (row.status === status) return;
    await this.repository.updateInstitution(id, { status });
    await this.audit.log({
      action: suspended ? 'platform.institution.suspended' : 'platform.institution.reactivated',
      entity: 'institution',
      entityId: id,
      institutionId: null,
      before: { status: row.status },
      after: { status, reason: reason ?? null },
    });
  }

  // ─── Modules ───

  /** Modules entiers seulement : une partie (congés) suit son module et se règle dans l'établissement (D-109). */
  async modules(): Promise<PlatformModuleDto[]> {
    const rows = await this.repository.modules();
    return rows
      .filter((m) => isPlatformModule(m.code))
      .map((m) => ({
        code: m.code,
        name: m.name,
        description: m.description,
        version: m.version,
        dependencies: m.dependencies,
        status: m.status,
      }));
  }

  async setModuleStatus(code: string, status: 'available' | 'maintenance'): Promise<void> {
    if (!isPlatformModule(code)) throw notFound('Module introuvable.');
    await this.repository.setModuleStatus(code, status);
    await this.audit.log({
      action: 'platform.module.status_changed',
      entity: 'module',
      entityId: null,
      institutionId: null,
      after: { module: code, status },
    });
  }

  /** État des modules de l'établissement courant (à appeler dans son contexte). */
  private async institutionModules(institutionId: string): Promise<PlatformInstitutionModuleDto[]> {
    const [catalog, activations, allowed] = await Promise.all([
      this.modules(),
      this.repository.activations(institutionId),
      this.subscriptions.allowedModules(institutionId),
    ]);
    const choice = new Map(activations.map((a) => [a.moduleCode, a.enabled]));
    return catalog.map((m) => ({
      ...m,
      enabled: choice.get(m.code) ?? true,
      inPlan: allowed ? allowed.has(m.code) : null,
    }));
  }

  /**
   * Activation ou désactivation d'un module pour un établissement par le Super Admin, avec les mêmes règles de
   * dépendances que pour le directeur. Désactiver ne supprime aucune donnée (CLAUDE.md §5.9).
   */
  async setInstitutionModule(institutionId: string, code: string, enabled: boolean): Promise<void> {
    if (!isPlatformModule(code)) throw notFound('Module introuvable.');
    if (!(await this.repository.findInstitution(institutionId))) {
      throw notFound('Établissement introuvable.');
    }
    await withTenant(institutionId, async () => {
      const modules = await this.institutionModules(institutionId);
      const current = modules.find((m) => m.code === code);
      if (!current || current.enabled === enabled) return;
      const state = new Map(modules.map((m) => [m.code, m.enabled]));
      const blockers = activationBlockers(code, enabled, (c: ModuleCode) => state.get(c) ?? true);
      if (blockers.length > 0) {
        const names = blockers.map((b) => MODULE_CATALOG.find((m) => m.code === b)?.name ?? b);
        throw new ApiException(
          HttpStatus.CONFLICT,
          enabled ? 'MODULE_DEPENDENCY_DISABLED' : 'MODULE_REQUIRED_BY_OTHERS',
          enabled
            ? `Activez d'abord : ${names.join(', ')}.`
            : `Ce module est utilisé par : ${names.join(', ')}. Désactivez-les d'abord.`,
          { modules: blockers },
        );
      }
      await this.repository.setEnabled(institutionId, code, enabled, currentUserId());
    });
    await this.audit.log({
      action: enabled ? 'platform.module.enabled' : 'platform.module.disabled',
      entity: 'module',
      entityId: institutionId,
      institutionId: null,
      after: { module: code, enabled },
    });
  }

  // ─── Statistiques et journal ───

  async stats(): Promise<PlatformStatsDto> {
    const yearStart = new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
    const months = lastMonths(12);
    const since = new Date(`${months[0]}-01T00:00:00Z`);
    const [counts, usage, plans, payments, modules, byMonth, creations, security] =
      await Promise.all([
        this.repository.institutionCounts(),
        this.plansRepository.usage(),
        this.repository.plans(),
        this.repository.paymentsTotalSince(yearStart),
        this.repository.modules(),
        this.repository.paymentsByMonth(since),
        this.repository.institutionCreationDates(),
        this.securityLogs({ page: 1, pageSize: 6 } as ListQuery),
      ]);
    const largest = usage
      .filter((u) => Number(u.students) > 0)
      .sort((a, b) => Number(b.students) - Number(a.students))
      .slice(0, 8);
    const names = new Map(
      (largest.length
        ? await this.repository.institutionNames(largest.map((u) => u.institution_id))
        : []
      ).map((i) => [i.id, i.name]),
    );
    const amountBy = new Map(byMonth.map((r) => [r.period, Number(r.amount)]));
    const created = creations.map((c) => c.createdAt.toISOString().slice(0, 7));
    let database: 'ok' | 'error' = 'ok';
    await this.prisma.ping().catch(() => {
      database = 'error';
    });
    const active = counts.find((c) => c.status === 'active')?._count._all ?? 0;
    const suspended = counts.find((c) => c.status === 'suspended')?._count._all ?? 0;
    const subscribed = plans.reduce((n, p) => n + p.subscriptions, 0);
    const totals = usage.reduce(
      (acc, u) => ({
        students: acc.students + Number(u.students),
        users: acc.users + Number(u.users),
        campuses: acc.campuses + Number(u.campuses),
        storageMb: acc.storageMb + Number(u.storage_bytes) / 1024 / 1024,
      }),
      { students: 0, users: 0, campuses: 0, storageMb: 0 },
    );
    return {
      institutions: { total: active + suspended, active, suspended },
      usage: { ...totals, storageMb: Math.ceil(totals.storageMb) },
      subscriptions: plans
        .filter((p) => p.subscriptions > 0)
        .map((p) => ({ planName: p.name, count: p.subscriptions })),
      withoutSubscription: Math.max(0, active + suspended - subscribed),
      paymentsThisYear: payments,
      modulesInMaintenance: modules.filter((m) => m.status === 'maintenance').length,
      health: { database },
      studentsByInstitution: largest.map((u) => ({
        id: u.institution_id,
        name: names.get(u.institution_id) ?? '—',
        students: Number(u.students),
      })),
      // Fin de mois : établissements créés jusqu'à ce mois inclus (AAAA-MM se compare comme du texte).
      growth: months.map((period) => ({
        period,
        institutions: created.filter((c) => c <= period).length,
      })),
      revenue: months.map((period) => ({ period, amount: amountBy.get(period) ?? 0 })),
      recentSecurity: security.data,
    };
  }

  async securityLogs(query: ListQuery): Promise<PaginatedResult<SecurityLogRow>> {
    const { skip, take } = skipTake(query);
    const rows = await this.repository.securityLogs(query.q, skip, take);
    const actorIds = [...new Set(rows.map((r) => r.actor_user_id).filter((v): v is string => !!v))];
    // Fiche d'établissement visée (entity_id d'une opération sur un établissement ou ses modules).
    const institutionIds = [
      ...new Set(
        rows
          .filter((r) => r.entity_type === 'institution' || r.entity_type === 'module')
          .map((r) => r.entity_id)
          .filter((v): v is string => !!v && UUID.test(v)),
      ),
    ];
    const [actors, institutions] = await Promise.all([
      actorIds.length ? this.repository.usersByIds(actorIds) : Promise.resolve([]),
      institutionIds.length
        ? this.repository.institutionNames(institutionIds)
        : Promise.resolve([]),
    ]);
    const actorBy = new Map(actors.map((a) => [a.id, a.email]));
    const institutionBy = new Map(institutions.map((i) => [i.id, i.name]));
    return paginated(
      rows.map((r) => ({
        id: r.id,
        at: r.created_at.toISOString(),
        action: r.action,
        actor: r.actor_user_id ? (actorBy.get(r.actor_user_id) ?? null) : null,
        institution: r.entity_id ? (institutionBy.get(r.entity_id) ?? null) : null,
        ip: r.ip,
      })),
      Number(rows[0]?.total ?? 0),
      query,
    );
  }
}
