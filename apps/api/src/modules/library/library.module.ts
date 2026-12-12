import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { AcademicsModule } from '../academics/academics.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import { LibraryController, PublicLibraryController } from './library.controller';
import { LibraryRepository } from './library.repository';
import { LibraryService } from './library.service';

/**
 * Module 22 (première partie) : bibliothèque numérique. Dépend des contrats publics des modules 04 (formations),
 * 07 (formations suivies par l'étudiant) et 09 (droit complet ou limité), sans cycle.
 */
@Module({
  imports: [AuthModule, AcademicsModule, StudentsModule, TeachersModule],
  controllers: [LibraryController, PublicLibraryController],
  providers: [LibraryRepository, LibraryService],
})
export class LibraryModule {}
