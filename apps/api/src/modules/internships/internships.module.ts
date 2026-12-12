import { Module } from '@nestjs/common';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import { InternshipsController } from './internships.controller';
import { InternshipsRepository } from './internships.repository';
import { InternshipsService } from './internships.service';

/**
 * Module 21 : stages et entreprises. Dépend des contrats publics des modules 07 (étudiants) et 09 (enseignants,
 * droit complet ou limité). Contrat public : `InternshipsService` (utilisé par l'extension santé, module 20).
 */
@Module({
  imports: [StudentsModule, TeachersModule],
  controllers: [InternshipsController],
  providers: [InternshipsRepository, InternshipsService],
  exports: [InternshipsService],
})
export class InternshipsModule {}
