import { Controller, Get } from '@nestjs/common';
import type { DashboardSummary } from '@educore/validation';
import { RequirePermission } from '../../core/auth/decorators';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @RequirePermission('dashboard.director.read')
  @Get('summary')
  summary(): Promise<DashboardSummary> {
    return this.dashboard.summary();
  }
}
