import { Injectable } from '@nestjs/common';
import { provisionDefaultRoles, type Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/**
 * Accès Prisma de la console du Super Admin (module 19). Tables de plateforme (établissements, registre des modules,
 * offres, abonnements, paiements, journal de plateforme) ; les tables d'un établissement ne sont lues ou écrites
 * qu'à travers `withTenant` (création de l'établissement, activation de ses modules).
 */
@Injectable()
export class PlatformRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Établissements ───

  async listInstitutions(where: Prisma.InstitutionWhereInput, skip: number, take: number) {
    const [rows, total] = await Promise.all([
      this.prisma.db.institution.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: { id: true, name: true, slug: true, status: true, createdAt: true },
      }),
      this.prisma.db.institution.count({ where }),
    ]);
    return { rows, total };
  }

  findInstitution(id: string) {
    return this.prisma.db.institution.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true, slug: true, status: true, createdAt: true },
    });
  }

  slugExists(slug: string) {
    return this.prisma.db.institution.findUnique({ where: { slug }, select: { id: true } });
  }

  createInstitution(name: string, slug: string) {
    return this.prisma.db.institution.create({ data: { name, slug } });
  }

  updateInstitution(id: string, data: Prisma.InstitutionUpdateInput) {
    return this.prisma.db.institution.update({ where: { id }, data });
  }

  /** Rôles par défaut de l'établissement courant (à appeler dans son contexte). */
  provisionRoles(institutionId: string) {
    // Client de transaction étendu (filtre établissement) : mêmes méthodes que le client Prisma de base.
    return this.prisma.tx((tx) =>
      provisionDefaultRoles(tx as unknown as Prisma.TransactionClient, institutionId),
    );
  }

  /** Directeurs généraux de l'établissement courant (à appeler dans son contexte). */
  directors() {
    return this.prisma.db.userRole.findMany({
      where: { role: { code: 'institution_admin', deletedAt: null } },
      select: {
        user: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
            memberships: { select: { status: true } },
          },
        },
      },
    });
  }

  pendingDirectorInvitations() {
    return this.prisma.db.invitation.findMany({
      where: {
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        role: { code: 'institution_admin' },
      },
      select: { email: true },
    });
  }

  directorRoleId() {
    return this.prisma.db.role.findFirst({
      where: { code: 'institution_admin', deletedAt: null },
      select: { id: true },
    });
  }

  // ─── Modules ───

  modules() {
    return this.prisma.db.module.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  setModuleStatus(code: string, status: 'available' | 'maintenance') {
    return this.prisma.db.module.update({ where: { code }, data: { status } });
  }

  /** Choix d'activation de l'établissement courant (à appeler dans son contexte). */
  activations(institutionId: string) {
    return this.prisma.db.institutionModule.findMany({
      where: { institutionId },
      select: { moduleCode: true, enabled: true },
    });
  }

  setEnabled(institutionId: string, moduleCode: string, enabled: boolean, userId: string | null) {
    return this.prisma.db.institutionModule.upsert({
      where: { institutionId_moduleCode: { institutionId, moduleCode } },
      create: { institutionId, moduleCode, enabled, updatedById: userId },
      update: { enabled, updatedById: userId },
    });
  }

  // ─── Offres ───

  async plans() {
    const [plans, counts] = await Promise.all([
      this.prisma.db.subscriptionPlan.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.db.subscription.groupBy({
        by: ['planId'],
        where: { status: { in: ['trial', 'active'] } },
        _count: { _all: true },
      }),
    ]);
    const byPlan = new Map(counts.map((c) => [c.planId, c._count._all]));
    return plans.map((p) => ({ ...p, subscriptions: byPlan.get(p.id) ?? 0 }));
  }

  findPlan(id: string) {
    return this.prisma.db.subscriptionPlan.findUnique({ where: { id } });
  }

  createPlan(data: Prisma.SubscriptionPlanCreateInput) {
    return this.prisma.db.subscriptionPlan.create({ data });
  }

  updatePlan(id: string, data: Prisma.SubscriptionPlanUpdateInput) {
    return this.prisma.db.subscriptionPlan.update({ where: { id }, data });
  }

  // ─── Abonnements et paiements ───

  subscriptionsOf(institutionId: string) {
    return this.prisma.db.subscription.findMany({
      where: { institutionId },
      orderBy: [{ startsOn: 'desc' }, { createdAt: 'desc' }],
      include: {
        plan: { select: { id: true, code: true, name: true } },
        payments: { orderBy: { paidOn: 'desc' } },
      },
    });
  }

  currentSubscriptions(institutionIds: string[]) {
    return this.prisma.db.subscription.findMany({
      where: { institutionId: { in: institutionIds }, status: { in: ['trial', 'active'] } },
      include: { plan: true },
    });
  }

  findSubscription(id: string) {
    return this.prisma.db.subscription.findUnique({ where: { id }, include: { plan: true } });
  }

  /** Remplace l'abonnement en cours (résilié) par un nouveau, dans une transaction. */
  replaceCurrentSubscription(
    institutionId: string,
    data: Omit<Prisma.SubscriptionUncheckedCreateInput, 'institutionId'>,
    userId: string | null,
  ) {
    return this.prisma.db.$transaction(async (tx) => {
      const previous = await tx.subscription.findFirst({
        where: { institutionId, status: { in: ['trial', 'active'] } },
      });
      if (previous) {
        await tx.subscription.update({
          where: { id: previous.id },
          data: { status: 'cancelled', updatedById: userId },
        });
      }
      const created = await tx.subscription.create({
        data: { ...data, institutionId, createdById: userId },
      });
      return { previous, created };
    });
  }

  updateSubscription(id: string, data: Prisma.SubscriptionUncheckedUpdateInput) {
    return this.prisma.db.subscription.update({ where: { id }, data });
  }

  findPayment(id: string) {
    return this.prisma.db.subscriptionPayment.findUnique({ where: { id } });
  }

  /** Paiement avec une référence unique ABO-AAAA-NNNNNN, attribuée sous verrou dans la transaction. */
  createPayment(data: Omit<Prisma.SubscriptionPaymentUncheckedCreateInput, 'reference'>) {
    return this.prisma.db.$transaction(async (tx) => {
      const year = new Date().getFullYear();
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('subscription_payments_reference'))`;
      const prefix = `ABO-${year}-`;
      const last = await tx.subscriptionPayment.findFirst({
        where: { reference: { startsWith: prefix } },
        orderBy: { reference: 'desc' },
        select: { reference: true },
      });
      const next = last ? Number(last.reference.slice(prefix.length)) + 1 : 1;
      return tx.subscriptionPayment.create({
        data: { ...data, reference: `${prefix}${String(next).padStart(6, '0')}` },
      });
    });
  }

  cancelPayment(id: string, reason: string, userId: string | null) {
    return this.prisma.db.subscriptionPayment.update({
      where: { id },
      data: { cancelledAt: new Date(), cancelReason: reason, cancelledById: userId },
    });
  }

  async paymentsTotalSince(since: Date): Promise<number> {
    const agg = await this.prisma.db.subscriptionPayment.aggregate({
      where: { cancelledAt: null, paidOn: { gte: since } },
      _sum: { amount: true },
    });
    return agg._sum.amount ?? 0;
  }

  // ─── Statistiques et journaux ───

  /** Encaissements d'abonnement (hors annulés) par mois depuis `since`. */
  paymentsByMonth(since: Date) {
    return this.prisma.db.$queryRaw<Array<{ period: string; amount: bigint }>>`
      SELECT to_char(date_trunc('month', paid_on), 'YYYY-MM') AS period, SUM(amount)::bigint AS amount
      FROM subscription_payments
      WHERE cancelled_at IS NULL AND paid_on >= ${since}::date
      GROUP BY 1`;
  }

  /** Dates de création des établissements (pour leur évolution mois par mois). */
  institutionCreationDates() {
    return this.prisma.db.institution.findMany({
      where: { deletedAt: null },
      select: { createdAt: true },
    });
  }

  institutionCounts() {
    return this.prisma.db.institution.groupBy({
      by: ['status'],
      where: { deletedAt: null },
      _count: { _all: true },
    });
  }

  /** Journal de plateforme : opérations sans établissement (Super Admin, connexions, refus). */
  securityLogs(q: string | undefined, skip: number, take: number) {
    return this.prisma.db.$queryRaw<
      Array<{
        id: string;
        created_at: Date;
        action: string;
        actor_user_id: string | null;
        entity_type: string;
        entity_id: string | null;
        ip: string | null;
        total: bigint;
      }>
    >`SELECT * FROM educore_platform_audit(${q ?? null}::text, ${take}::int, ${skip}::int)`;
  }

  usersByIds(ids: string[]) {
    return this.prisma.db.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, email: true },
    });
  }

  institutionNames(ids: string[]) {
    return this.prisma.db.institution.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
  }
}
