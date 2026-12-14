import { Body, Controller, Delete, Get, Put, Query } from '@nestjs/common';
import {
  dashboardLayoutSchema,
  dashboardQuerySchema,
  type DashboardDto,
  type DashboardLayoutInput,
} from '@educore/validation';
import type { z } from 'zod';
import { Authenticated } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { DashboardService } from './dashboard.service';

/**
 * Tableau de bord principal : ouvert à tout utilisateur de l'établissement, chaque carte étant filtrée par sa
 * permission (un rôle sans aucun indicateur reçoit un tableau vide).
 */
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Authenticated()
  @Get()
  get(
    @Query(new ZodValidationPipe(dashboardQuerySchema))
    query: z.infer<typeof dashboardQuerySchema>,
  ): Promise<DashboardDto> {
    return this.dashboard.get(query.refresh ?? false, query.view ?? 'mine');
  }

  @Authenticated()
  @Put('layout')
  saveLayout(
    @Body(new ZodValidationPipe(dashboardLayoutSchema)) body: DashboardLayoutInput,
  ): Promise<DashboardDto> {
    return this.dashboard.saveLayout(body);
  }

  @Authenticated()
  @Delete('layout')
  resetLayout(): Promise<DashboardDto> {
    return this.dashboard.resetLayout();
  }
}
