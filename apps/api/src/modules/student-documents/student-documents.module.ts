import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { DocumentsModule } from '../documents/documents.module';
import { InstitutionModule } from '../institution/institution.module';
import { StudentsModule } from '../students/students.module';
import {
  DocumentRequestsController,
  DocumentsRegistryController,
  StudentDocumentsController,
} from './student-documents.controller';
import { StudentDocumentsRepository } from './student-documents.repository';
import { StudentDocumentsService } from './student-documents.service';

/**
 * Module 08 (suite) — documents délivrés aux étudiants : certificats, attestations, cartes, demandes, et registre
 * consultable dans la portée des dossiers. Dépend du moteur (documents) et du module 07 (étudiants), sans cycle.
 */
@Module({
  imports: [DocumentsModule, StudentsModule, InstitutionModule, AcademicsModule],
  controllers: [
    DocumentsRegistryController,
    StudentDocumentsController,
    DocumentRequestsController,
  ],
  providers: [StudentDocumentsRepository, StudentDocumentsService],
})
export class StudentDocumentsModule {}
