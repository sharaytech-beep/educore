import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  cancelSubscriptionPaymentSchema,
  createPlatformInstitutionSchema,
  createSubscriptionPaymentSchema,
  createSubscriptionSchema,
  inviteDirectorSchema,
  planInputSchema,
  platformInstitutionListQuerySchema,
  securityLogQuerySchema,
  setModuleEnabledSchema,
  setModuleStatusSchema,
  suspendInstitutionSchema,
  updatePlatformInstitutionSchema,
  updateSubscriptionSchema,
  type CancelSubscriptionPaymentInput,
  type CreatePlatformInstitutionInput,
  type CreateSubscriptionInput,
  type CreateSubscriptionPaymentInput,
  type InviteDirectorInput,
  type PlanInput,
  type PlatformInstitutionListQuery,
  type SecurityLogQuery,
  type SetModuleEnabledInput,
  type SetModuleStatusInput,
  type SuspendInstitutionInput,
  type UpdatePlatformInstitutionInput,
  type UpdateSubscriptionInput,
} from '@educore/validation';
import { RequirePermission } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { PlatformService } from './platform.service';
import { SubscriptionsService } from './subscriptions.service';

const uuid = new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });

/** Console du Super Admin (module 19) : routes hors établissement, permissions platform.*. */
@Controller('platform')
export class PlatformController {
  constructor(
    private readonly platform: PlatformService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  // ─── Statistiques et journal ───

  @RequirePermission('platform.stats.read')
  @Get('stats')
  stats() {
    return this.platform.stats();
  }

  @RequirePermission('platform.security_log.read')
  @Get('security-logs')
  securityLogs(@Query(new ZodValidationPipe(securityLogQuerySchema)) query: SecurityLogQuery) {
    return this.platform.securityLogs(query);
  }

  // ─── Établissements ───

  @RequirePermission('platform.stats.read')
  @Get('institutions')
  list(
    @Query(new ZodValidationPipe(platformInstitutionListQuerySchema))
    query: PlatformInstitutionListQuery,
  ) {
    return this.platform.listInstitutions(query);
  }

  @RequirePermission('platform.institution.create')
  @Post('institutions')
  create(
    @Body(new ZodValidationPipe(createPlatformInstitutionSchema))
    body: CreatePlatformInstitutionInput,
  ) {
    return this.platform.createInstitution(body);
  }

  @RequirePermission('platform.stats.read')
  @Get('institutions/:id')
  detail(@Param('id', uuid) id: string) {
    return this.platform.institution(id);
  }

  @RequirePermission('platform.institution.update')
  @Patch('institutions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async rename(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(updatePlatformInstitutionSchema))
    body: UpdatePlatformInstitutionInput,
  ): Promise<void> {
    await this.platform.rename(id, body.name);
  }

  @RequirePermission('platform.institution.create')
  @Post('institutions/:id/director-invitations')
  @HttpCode(HttpStatus.NO_CONTENT)
  async inviteDirector(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(inviteDirectorSchema)) body: InviteDirectorInput,
  ): Promise<void> {
    await this.platform.inviteDirector(id, body.email);
  }

  @RequirePermission('platform.institution.suspend')
  @Post('institutions/:id/suspend')
  @HttpCode(HttpStatus.NO_CONTENT)
  async suspend(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(suspendInstitutionSchema)) body: SuspendInstitutionInput,
  ): Promise<void> {
    await this.platform.setSuspended(id, true, body.reason);
  }

  @RequirePermission('platform.institution.suspend')
  @Post('institutions/:id/reactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reactivate(@Param('id', uuid) id: string): Promise<void> {
    await this.platform.setSuspended(id, false);
  }

  @RequirePermission('platform.module.manage')
  @Patch('institutions/:id/modules/:code')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setInstitutionModule(
    @Param('id', uuid) id: string,
    @Param('code') code: string,
    @Body(new ZodValidationPipe(setModuleEnabledSchema)) body: SetModuleEnabledInput,
  ): Promise<void> {
    await this.platform.setInstitutionModule(id, code, body.enabled);
  }

  // ─── Registre des modules ───

  @RequirePermission('platform.module.manage')
  @Get('modules')
  modules() {
    return this.platform.modules();
  }

  @RequirePermission('platform.module.manage')
  @Patch('modules/:code')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setModuleStatus(
    @Param('code') code: string,
    @Body(new ZodValidationPipe(setModuleStatusSchema)) body: SetModuleStatusInput,
  ): Promise<void> {
    await this.platform.setModuleStatus(code, body.status);
  }

  // ─── Offres ───

  @RequirePermission('platform.plan.manage')
  @Get('plans')
  plans() {
    return this.subscriptions.plans();
  }

  @RequirePermission('platform.plan.manage')
  @Post('plans')
  createPlan(@Body(new ZodValidationPipe(planInputSchema)) body: PlanInput) {
    return this.subscriptions.createPlan(body);
  }

  @RequirePermission('platform.plan.manage')
  @Put('plans/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updatePlan(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(planInputSchema)) body: PlanInput,
  ): Promise<void> {
    await this.subscriptions.updatePlan(id, body);
  }

  // ─── Abonnements et paiements ───

  @RequirePermission('platform.subscription.manage')
  @Post('institutions/:id/subscriptions')
  subscribe(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(createSubscriptionSchema)) body: CreateSubscriptionInput,
  ) {
    return this.subscriptions.subscribe(id, body);
  }

  @RequirePermission('platform.subscription.manage')
  @Patch('institutions/:id/subscriptions/:subscriptionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateSubscription(
    @Param('id', uuid) id: string,
    @Param('subscriptionId', uuid) subscriptionId: string,
    @Body(new ZodValidationPipe(updateSubscriptionSchema)) body: UpdateSubscriptionInput,
  ): Promise<void> {
    await this.subscriptions.update(id, subscriptionId, body);
  }

  @RequirePermission('platform.subscription.manage')
  @Post('institutions/:id/subscriptions/:subscriptionId/payments')
  addPayment(
    @Param('id', uuid) id: string,
    @Param('subscriptionId', uuid) subscriptionId: string,
    @Body(new ZodValidationPipe(createSubscriptionPaymentSchema))
    body: CreateSubscriptionPaymentInput,
  ) {
    return this.subscriptions.addPayment(id, subscriptionId, body);
  }

  @RequirePermission('platform.subscription.manage')
  @Post('institutions/:id/subscription-payments/:paymentId/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelPayment(
    @Param('id', uuid) id: string,
    @Param('paymentId', uuid) paymentId: string,
    @Body(new ZodValidationPipe(cancelSubscriptionPaymentSchema))
    body: CancelSubscriptionPaymentInput,
  ): Promise<void> {
    await this.subscriptions.cancelPayment(id, paymentId, body.reason);
  }
}
