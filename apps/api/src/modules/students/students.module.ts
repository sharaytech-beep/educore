import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { AcademicsModule } from '../academics/academics.module';
import { AdmissionsModule } from '../admissions/admissions.module';
import { DocumentsModule } from '../documents/documents.module';
import { InstitutionModule } from '../institution/institution.module';
import { TeachersModule } from '../teachers/teachers.module';
import { EnrollmentsService } from './enrollments.service';
import {
  EnrollmentsController,
  GuardiansController,
  StudentsController,
} from './students.controller';
import { StudentsHistoryService } from './students.history';
import { StudentsImportService } from './students.import';
import { StudentsRepository } from './students.repository';
import { StudentsScope } from './students.scope';
import { StudentsIndicators } from './students.indicators';
import { StudentsStatsRepository } from './students-stats.repository';
import { StudentsService } from './students.service';
import { StudentsWorkspace } from './students.workspace';

/**
 * Module 07 : dossiers étudiants, matricules, inscriptions et réinscriptions annuelles, tuteurs, pièces, import et
 * exports. Consomme `admission.accepted` (module 06) pour créer l'étudiant admis. Contrat public : `StudentsService`.
 */
@Module({
  imports: [
    AuthModule,
    InstitutionModule,
    AcademicsModule,
    AdmissionsModule,
    DocumentsModule,
    TeachersModule,
  ],
  controllers: [StudentsController, EnrollmentsController, GuardiansController],
  providers: [
    StudentsRepository,
    StudentsScope,
    StudentsService,
    EnrollmentsService,
    StudentsImportService,
    StudentsHistoryService,
    StudentsWorkspace,
    StudentsStatsRepository,
    StudentsIndicators,
  ],
  exports: [StudentsService, EnrollmentsService, StudentsHistoryService],
})
export class StudentsModule {}
