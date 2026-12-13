import { Global, Module } from '@nestjs/common';
import { PlanLimitsService } from './plan-limits.service';
import { PlansRepository } from './plans.repository';

/** Limites des offres (module 19), utilisables par tous les modules. */
@Global()
@Module({
  providers: [PlansRepository, PlanLimitsService],
  exports: [PlanLimitsService, PlansRepository],
})
export class PlansModule {}
