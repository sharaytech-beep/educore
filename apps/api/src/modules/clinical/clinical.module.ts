import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { InternshipsModule } from '../internships/internships.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import { ClinicalController } from './clinical.controller';
import { ClinicalRepository } from './clinical.repository';
import { ClinicalService } from './clinical.service';

/**
 * Module 20 : extension santé (activable par établissement). S'appuie sur le contrat public du module 21
 * (`InternshipsService`) et sur ceux des modules 04, 07 et 09 ; ne lit jamais les tables d'un autre module.
 */
@Module({
  imports: [InternshipsModule, AcademicsModule, StudentsModule, TeachersModule],
  controllers: [ClinicalController],
  providers: [ClinicalRepository, ClinicalService],
})
export class ClinicalModule {}
