import { Module } from '@nestjs/common';
import { InstitutionModule } from '../institution/institution.module';
import { ReportingModule } from '../reporting/reporting.module';
import { DashboardController } from './dashboard.controller';
import { DashboardRepository } from './dashboard.repository';
import { DashboardService } from './dashboard.service';

/** Tableau de bord principal (modules 05 et 18) : cartes personnalisables issues des indicateurs déclarés. */
@Module({
  imports: [InstitutionModule, ReportingModule],
  controllers: [DashboardController],
  providers: [DashboardRepository, DashboardService],
})
export class DashboardModule {}
