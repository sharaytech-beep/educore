import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { SchedulesModule } from '../schedules/schedules.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import {
  AttendanceController,
  JustificationsController,
  StudentAttendanceController,
} from './attendance.controller';
import { AttendanceIndicators } from './attendance.indicators';
import { AttendanceStatsRepository } from './attendance-stats.repository';
import { AttendanceRepository } from './attendance.repository';
import { AttendanceService } from './attendance.service';
import { JustificationsService } from './justifications.service';

/**
 * Module 11 : appel des séances (enseignant affecté, QR dynamique, surveillance), verrouillage et corrections
 * tracées, justificatifs, seuils d'alerte et statistiques. Consomme les contrats publics des modules 04, 07, 09 et 10.
 * Émet attendance.taken, attendance.threshold_reached et attendance.justification_reviewed.
 */
@Module({
  imports: [AcademicsModule, StudentsModule, TeachersModule, SchedulesModule],
  controllers: [AttendanceController, StudentAttendanceController, JustificationsController],
  providers: [
    AttendanceRepository,
    AttendanceService,
    JustificationsService,
    AttendanceStatsRepository,
    AttendanceIndicators,
  ],
  exports: [AttendanceService],
})
export class AttendanceModule {}
