import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { DocumentsModule } from '../documents/documents.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import { RoomBookingsService } from './room-bookings.service';
import {
  RoomBookingsController,
  ScheduleSeriesController,
  ScheduleSessionsController,
  SchedulesController,
} from './schedules.controller';
import { SchedulesRepository } from './schedules.repository';
import { SchedulesService } from './schedules.service';

/**
 * Module 10 : emplois du temps (séries hebdomadaires, séances, exceptions), contrôle des conflits, calendriers,
 * exports PDF et iCal, réservations de salles. Consomme les contrats publics des modules 04, 07 et 09.
 * Émet schedule.changed et schedule.session_completed. Contrat public : `SchedulesService` (séances du jour, module 11).
 */
@Module({
  imports: [AcademicsModule, StudentsModule, TeachersModule, DocumentsModule],
  controllers: [
    SchedulesController,
    ScheduleSeriesController,
    ScheduleSessionsController,
    RoomBookingsController,
  ],
  providers: [SchedulesRepository, SchedulesService, RoomBookingsService],
  exports: [SchedulesService],
})
export class SchedulesModule {}
