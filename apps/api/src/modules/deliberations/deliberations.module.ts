import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { AttendanceModule } from '../attendance/attendance.module';
import { DocumentsModule } from '../documents/documents.module';
import { GradesModule } from '../grades/grades.module';
import { InstitutionModule } from '../institution/institution.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import {
  DeliberationResultsController,
  DeliberationSettingsController,
  DeliberationsController,
  StudentResultsController,
} from './deliberations.controller';
import { DeliberationDocumentsService } from './deliberations.documents';
import { PromotionExportService } from './deliberations.export';
import { DeliberationGraduatesService } from './deliberations.graduates';
import { DeliberationsIndicators } from './deliberations.indicators';
import { DeliberationLabelsSync } from './deliberations.labels';
import { DeliberationsStatsRepository } from './deliberations-stats.repository';
import { DeliberationsRepository } from './deliberations.repository';
import { DeliberationsService } from './deliberations.service';
import { HistoryImportCommitService } from './history-import.commit';
import { HistoryImportController } from './history-import.controller';
import { HistoryImportService } from './history-import.service';

/**
 * Module 13 : délibérations (étapes de la saisie à la publication, calcul par le moteur avec la règle de la
 * formation, jury, validation officielle qui verrouille, réouverture motivée), relevés et bulletins au modèle de
 * l'établissement, attestations de réussite, procès-verbal. Émet deliberations.validated, results.published et
 * deliberations.reopened. Contrats publics : `DeliberationsService`, `DeliberationGraduatesService` (diplômés, module 23c).
 */
@Module({
  imports: [
    AcademicsModule,
    InstitutionModule,
    StudentsModule,
    TeachersModule,
    GradesModule,
    AttendanceModule,
    DocumentsModule,
  ],
  controllers: [
    DeliberationSettingsController,
    DeliberationsController,
    DeliberationResultsController,
    StudentResultsController,
    HistoryImportController,
  ],
  providers: [
    DeliberationsRepository,
    DeliberationsService,
    DeliberationDocumentsService,
    PromotionExportService,
    DeliberationsStatsRepository,
    DeliberationsIndicators,
    DeliberationGraduatesService,
    HistoryImportService,
    HistoryImportCommitService,
    DeliberationLabelsSync,
  ],
  exports: [DeliberationsService, DeliberationGraduatesService],
})
export class DeliberationsModule {}
