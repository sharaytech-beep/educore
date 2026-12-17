import { Module } from '@nestjs/common';
import { InstitutionModule } from '../institution/institution.module';
import {
  AcademicTreeController,
  ClassesController,
  CurriculaController,
  CurriculumSubjectsController,
  DegreesController,
  GradingRulesController,
  LevelsController,
  ProgramsController,
  SpecializationsController,
  SubjectsController,
  TeachingUnitsController,
} from './academics.controller';
import { AcademicsWorkspace } from './academics.workspace';
import { CurriculaRepository } from './curricula.repository';
import { CurriculaService } from './curricula.service';
import { CurriculumLabelsService } from './curriculum-labels.service';
import { GradingRulesRepository } from './grading-rules.repository';
import { GradingRulesService } from './grading-rules.service';
import { ProgramSetupService } from './program-setup.service';
import { StructureRepository } from './structure.repository';
import { StructureService } from './structure.service';

/**
 * Module 04 : structure académique paramétrable (diplômes, formations, niveaux, spécialités, matières, classes),
 * maquettes pédagogiques versionnées par année, règles de calcul des notes et simulateur.
 * Contrat public : `StructureService` (classes pour la portée des rôles) et `GradingRulesService` (module 13).
 */
@Module({
  imports: [InstitutionModule],
  controllers: [
    AcademicTreeController,
    DegreesController,
    ProgramsController,
    LevelsController,
    SpecializationsController,
    SubjectsController,
    ClassesController,
    CurriculaController,
    TeachingUnitsController,
    CurriculumSubjectsController,
    GradingRulesController,
  ],
  providers: [
    StructureRepository,
    StructureService,
    CurriculaRepository,
    CurriculaService,
    CurriculumLabelsService,
    ProgramSetupService,
    GradingRulesRepository,
    GradingRulesService,
    AcademicsWorkspace,
  ],
  exports: [StructureService, GradingRulesService, CurriculaService],
})
export class AcademicsModule {}
