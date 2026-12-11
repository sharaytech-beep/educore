import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { InstitutionModule } from '../institution/institution.module';
import { AssignmentsService } from './assignments.service';
import { TeachersAccess } from './teachers.access';
import {
  TeacherVacationsController,
  TeachersController,
  TeachingAssignmentsController,
  TeachingHoursController,
  UnitResponsiblesController,
} from './teachers.controller';
import { TeachersRepository } from './teachers.repository';
import { TeachersService } from './teachers.service';
import { UnitResponsiblesService } from './unit-responsibles.service';
import { VacationsService } from './vacations.service';

/**
 * Module 09 : enseignants, pièces, contrats, disponibilités, affectations pédagogiques, heures et vacations.
 * Contrats publics : `TeachersAccess` (policy teacherCanAccess, PRD §8 règle 11), `TeachersService`
 * (disponibilités), `AssignmentsService` (heures des séances faites, module 10).
 * Émet teachers.assignment.changed et teachers.vacation.{validated,paid,cancelled}.
 */
@Module({
  imports: [InstitutionModule, AcademicsModule],
  controllers: [
    TeachersController,
    TeachingAssignmentsController,
    TeachingHoursController,
    TeacherVacationsController,
    UnitResponsiblesController,
  ],
  providers: [
    TeachersRepository,
    TeachersAccess,
    TeachersService,
    AssignmentsService,
    VacationsService,
    UnitResponsiblesService,
  ],
  exports: [TeachersAccess, TeachersService, AssignmentsService],
})
export class TeachersModule {}
