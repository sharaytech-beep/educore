import { HttpStatus, Injectable } from '@nestjs/common';
import { isModuleCode, parentModule } from '@educore/shared';
import type {
  CreateSubscriptionInput,
  CreateSubscriptionPaymentInput,
  PlanDto,
  PlanInput,
  SubscriptionDto,
  SubscriptionStatus,
  UpdateSubscriptionInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { currentUserId, notFound, toIsoDate } from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { PlanLimitsService } from '../../core/plans/plan-limits.service';
import { PlatformRepository } from './platform.repository';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoOrNull = (d: Date | null) => (d ? toIsoDate(d) : null);

/** Refuse les codes inconnus du registre (packages/shared/src/modules.ts) et les parties de module. */
function assertModuleCodes(codes: readonly string[]): string[] {
  const unknown = codes.filter((c) => !isModuleCode(c) || parentModule(c) !== null);
  if (unknown.length > 0) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'UNKNOWN_MODULE',
      `Module inconnu : ${unknown.join(', ')}.`,
      { modules: unknown },
    );
  }
  return [...new Set(codes)];
}

/**
 * Offres, abonnements et paiements d'abonnement (module 19, PRD §6.5). Montants en FCFA entiers ; un paiement n'est
 * jamais supprimé, il est annulé avec un motif ; un seul abonnement en cours (essai ou actif) par établissement.
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly repository: PlatformRepository,
    private readonly limits: PlanLimitsService,
    private readonly audit: AuditService,
  ) {}

  allowedModules(institutionId: string) {
    return this.limits.allowedModules(institutionId);
  }

  // ─── Offres ───

  async plans(): Promise<PlanDto[]> {
    const rows = await this.repository.plans();
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description,
      monthlyPrice: p.monthlyPrice,
      yearlyPrice: p.yearlyPrice,
      maxStudents: p.maxStudents,
      maxCampuses: p.maxCampuses,
      maxUsers: p.maxUsers,
      maxStorageMb: p.maxStorageMb,
      modules: p.modules,
      isActive: p.isActive,
      subscriptions: p.subscriptions,
    }));
  }

  async createPlan(input: PlanInput): Promise<{ id: string }> {
    const modules = assertModuleCodes(input.modules);
    try {
      const plan = await this.repository.createPlan({
        ...input,
        description: input.description ?? null,
        modules,
        updatedById: currentUserId(),
      });
      await this.audit.log({
        action: 'platform.plan.created',
        entity: 'subscription_plan',
        entityId: plan.id,
        institutionId: null,
        after: { ...input, modules },
      });
      return { id: plan.id };
    } catch (error) {
      throw this.duplicateCode(error);
    }
  }

  async updatePlan(id: string, input: PlanInput): Promise<void> {
    const before = await this.repository.findPlan(id);
    if (!before) throw notFound('Offre introuvable.');
    const modules = assertModuleCodes(input.modules);
    try {
      await this.repository.updatePlan(id, {
        ...input,
        description: input.description ?? null,
        modules,
        updatedById: currentUserId(),
      });
    } catch (error) {
      throw this.duplicateCode(error);
    }
    await this.audit.log({
      action: 'platform.plan.updated',
      entity: 'subscription_plan',
      entityId: id,
      institutionId: null,
      before: { ...before, createdAt: undefined, updatedAt: undefined },
      after: { ...input, modules },
    });
  }

  private duplicateCode(error: unknown): unknown {
    if ((error as { code?: string }).code === 'P2002') {
      return new ApiException(
        HttpStatus.CONFLICT,
        'PLAN_CODE_EXISTS',
        'Une offre porte déjà ce code.',
      );
    }
    return error;
  }

  // ─── Abonnements ───

  async listFor(institutionId: string): Promise<SubscriptionDto[]> {
    const rows = await this.repository.subscriptionsOf(institutionId);
    return rows.map((s) => ({
      id: s.id,
      plan: s.plan,
      status: s.status as SubscriptionStatus,
      startsOn: toIsoDate(s.startsOn),
      endsOn: isoOrNull(s.endsOn),
      extraModules: s.extraModules,
      notes: s.notes,
      paidTotal: s.payments.filter((p) => !p.cancelledAt).reduce((n, p) => n + p.amount, 0),
      payments: s.payments.map((p) => ({
        id: p.id,
        reference: p.reference,
        amount: p.amount,
        paidOn: toIsoDate(p.paidOn),
        method: p.method,
        externalRef: p.externalRef,
        periodStart: isoOrNull(p.periodStart),
        periodEnd: isoOrNull(p.periodEnd),
        cancelledAt: p.cancelledAt ? p.cancelledAt.toISOString() : null,
        cancelReason: p.cancelReason,
      })),
    }));
  }

  /** Nouvel abonnement : l'abonnement en cours, s'il existe, est résilié dans la même transaction. */
  async subscribe(institutionId: string, input: CreateSubscriptionInput): Promise<{ id: string }> {
    if (!(await this.repository.findInstitution(institutionId))) {
      throw notFound('Établissement introuvable.');
    }
    const plan = await this.repository.findPlan(input.planId);
    if (!plan || !plan.isActive) throw notFound('Offre introuvable.');
    const extraModules = assertModuleCodes(input.extraModules);
    const { previous, created } = await this.repository.replaceCurrentSubscription(
      institutionId,
      {
        planId: plan.id,
        status: input.status,
        startsOn: day(input.startsOn),
        endsOn: input.endsOn ? day(input.endsOn) : null,
        extraModules,
        notes: input.notes ?? null,
      },
      currentUserId(),
    );
    await this.audit.log({
      action: 'platform.subscription.created',
      entity: 'subscription',
      entityId: created.id,
      institutionId: null,
      before: previous ? { subscriptionId: previous.id, status: previous.status } : null,
      after: { institutionId, plan: plan.code, ...input, extraModules },
    });
    return { id: created.id };
  }

  async update(institutionId: string, id: string, input: UpdateSubscriptionInput): Promise<void> {
    const current = await this.repository.findSubscription(id);
    if (!current || current.institutionId !== institutionId) {
      throw notFound('Abonnement introuvable.');
    }
    const reopening =
      input.status &&
      ['trial', 'active'].includes(input.status) &&
      !['trial', 'active'].includes(current.status);
    if (reopening) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'SUBSCRIPTION_CLOSED',
        'Un abonnement expiré ou résilié ne se rouvre pas : créez un nouvel abonnement.',
      );
    }
    const endsOn = input.endsOn === undefined ? undefined : input.endsOn ? day(input.endsOn) : null;
    if (endsOn && endsOn < current.startsOn) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'La fin doit suivre le début.',
        {
          fields: { endsOn: 'La fin doit suivre le début.' },
        },
      );
    }
    await this.repository.updateSubscription(id, {
      ...(input.status ? { status: input.status } : {}),
      ...(endsOn !== undefined ? { endsOn } : {}),
      ...(input.extraModules ? { extraModules: assertModuleCodes(input.extraModules) } : {}),
      ...(input.notes !== undefined ? { notes: input.notes ?? null } : {}),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: 'platform.subscription.updated',
      entity: 'subscription',
      entityId: id,
      institutionId: null,
      before: {
        status: current.status,
        endsOn: isoOrNull(current.endsOn),
        extraModules: current.extraModules,
      },
      after: input,
    });
  }

  // ─── Paiements ───

  async addPayment(
    institutionId: string,
    subscriptionId: string,
    input: CreateSubscriptionPaymentInput,
  ): Promise<{ id: string; reference: string }> {
    const subscription = await this.repository.findSubscription(subscriptionId);
    if (!subscription || subscription.institutionId !== institutionId) {
      throw notFound('Abonnement introuvable.');
    }
    const payment = await this.repository.createPayment({
      institutionId,
      subscriptionId,
      amount: input.amount,
      paidOn: day(input.paidOn),
      method: input.method,
      externalRef: input.externalRef ?? null,
      periodStart: input.periodStart ? day(input.periodStart) : null,
      periodEnd: input.periodEnd ? day(input.periodEnd) : null,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: 'platform.subscription_payment.created',
      entity: 'subscription_payment',
      entityId: payment.id,
      institutionId: null,
      after: { institutionId, subscriptionId, reference: payment.reference, ...input },
    });
    return { id: payment.id, reference: payment.reference };
  }

  async cancelPayment(institutionId: string, id: string, reason: string): Promise<void> {
    const payment = await this.repository.findPayment(id);
    if (!payment || payment.institutionId !== institutionId)
      throw notFound('Paiement introuvable.');
    if (payment.cancelledAt) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'PAYMENT_CANCELLED',
        'Ce paiement est déjà annulé.',
      );
    }
    await this.repository.cancelPayment(id, reason, currentUserId());
    await this.audit.log({
      action: 'platform.subscription_payment.cancelled',
      entity: 'subscription_payment',
      entityId: id,
      institutionId: null,
      before: { reference: payment.reference, amount: payment.amount },
      after: { reason },
    });
  }
}
