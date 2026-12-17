import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { DocumentsModule } from '../documents/documents.module';
import { InstitutionModule } from '../institution/institution.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import { ExamsService } from './exams.service';
import {
  AssessmentsController,
  ExamCandidatesController,
  ExamPapersController,
  ExamSessionsController,
  GradeCorrectionsController,
  GradeClaimsController,
  GradeScalesController,
  StudentGradesController,
  SubjectAveragesController,
  UnitMarksController,
} from './grades.controller';
import { GradesHistoryService } from './grades.history';
import { GradesImport } from './grades.import';
import { GradesIndicators } from './grades.indicators';
import { GradesStatsRepository } from './grades-stats.repository';
import { GradesRepository } from './grades.repository';
import { GradesService } from './grades.service';

/**
 * Module 12 : barèmes, évaluations, saisie des notes par l'enseignant affecté, validation et verrouillage,
 * corrections tracées, moyennes de matière calculées par le moteur `@educore/shared` avec la règle du module 04,
 * sessions d'examen (épreuves, candidats, émargement, convocations). Émet grades.assessment_validated,
 * grades.correction_approved et grades.averages_computed (consommés par les délibérations, module 13).
 */
@Module({
  imports: [AcademicsModule, InstitutionModule, StudentsModule, TeachersModule, DocumentsModule],
  controllers: [
    GradeScalesController,
    AssessmentsController,
    SubjectAveragesController,
    UnitMarksController,
    GradeCorrectionsController,
    GradeClaimsController,
    ExamSessionsController,
    ExamPapersController,
    ExamCandidatesController,
    StudentGradesController,
  ],
  providers: [
    GradesRepository,
    GradesService,
    GradesImport,
    GradesHistoryService,
    ExamsService,
    GradesStatsRepository,
    GradesIndicators,
  ],
  exports: [GradesService, GradesHistoryService],
})
export class GradesModule {}
