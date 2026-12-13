import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { AcademicPeriodsController, AcademicYearsController } from './academic-years.controller';
import { AcademicYearsRepository } from './academic-years.repository';
import { AcademicYearsService } from './academic-years.service';
import { InstitutionWorkspace } from './institution.workspace';
import { ModulesController } from './modules.controller';
import { ModulesRepository } from './modules.repository';
import { ModulesService } from './modules.service';
import { NumberingController } from './numbering.controller';
import { NumberingRepository } from './numbering.repository';
import { NumberingService } from './numbering.service';
import { SettingsController } from './settings.controller';
import { SettingsRepository } from './settings.repository';
import { SettingsService } from './settings.service';
import { SignatoriesController } from './signatories.controller';
import { SignatoriesRepository } from './signatories.repository';
import { SignatoriesService } from './signatories.service';
import {
  BuildingsController,
  CampusesController,
  DepartmentsController,
  RoomsController,
} from './sites.controller';
import { SitesRepository } from './sites.repository';
import { SitesService } from './sites.service';

/**
 * Module 02 : établissement, signataires, campus, départements, salles, années et périodes académiques,
 * numérotation. Contrats publics pour les autres modules : AcademicYearsService (année de travail),
 * NumberingService (numéros sans doublon), SitesService (noms des campus et départements).
 */
@Module({
  imports: [AuthModule],
  controllers: [
    SettingsController,
    SignatoriesController,
    CampusesController,
    DepartmentsController,
    RoomsController,
    BuildingsController,
    AcademicYearsController,
    AcademicPeriodsController,
    NumberingController,
    ModulesController,
  ],
  providers: [
    SettingsRepository,
    SettingsService,
    SignatoriesRepository,
    SignatoriesService,
    SitesRepository,
    SitesService,
    AcademicYearsRepository,
    AcademicYearsService,
    NumberingRepository,
    NumberingService,
    ModulesRepository,
    ModulesService,
    InstitutionWorkspace,
  ],
  exports: [
    AcademicYearsService,
    NumberingService,
    SitesService,
    SettingsService,
    SignatoriesService,
  ],
})
export class InstitutionModule {}
