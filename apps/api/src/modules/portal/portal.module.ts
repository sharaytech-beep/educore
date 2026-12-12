import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import { CourseMaterialsController, PortalController } from './portal.controller';
import { PortalRepository } from './portal.repository';
import { PortalService } from './portal.service';

/**
 * Module 17 : portails étudiant, enseignant et parent. Profil du compte, coordonnées modifiables par l'étudiant,
 * confidentialité de l'étudiant majeur, supports de cours. Dépend des contrats publics des modules 04 (structure),
 * 07 (étudiants) et 09 (enseignants), sans cycle.
 */
@Module({
  imports: [AcademicsModule, StudentsModule, TeachersModule],
  controllers: [PortalController, CourseMaterialsController],
  providers: [PortalRepository, PortalService],
})
export class PortalModule {}
