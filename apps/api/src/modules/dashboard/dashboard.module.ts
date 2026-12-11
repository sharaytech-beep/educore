import { Module } from '@nestjs/common';
import { InstitutionModule } from '../institution/institution.module';
import { DashboardController } from './dashboard.controller';
import { DashboardRepository } from './dashboard.repository';
import { DashboardService } from './dashboard.service';

/** Module 05 : tableau de bord du directeur (indicateurs fournis par les modules via le registre). */
@Module({
  imports: [InstitutionModule],
  controllers: [DashboardController],
  providers: [DashboardRepository, DashboardService],
})
export class DashboardModule {}
