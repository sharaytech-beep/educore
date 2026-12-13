import { Module } from '@nestjs/common';
import { DeliberationsModule } from '../deliberations/deliberations.module';
import { StudentsModule } from '../students/students.module';
import { AlumniController, MyAlumniController } from './alumni.controller';
import { AlumniRepository } from './alumni.repository';
import { AlumniService } from './alumni.service';
import { GraduatesService } from './graduates.service';
import { OffersService } from './offers.service';

/**
 * Module 23c, anciens étudiants : diplômés confirmés par la scolarité après la délibération du dernier niveau
 * (contrats publics des modules 13 et 07), import des anciens d'avant EDUCORE, profil professionnel volontaire
 * (loi 2008-12), annuaire sur consentement, offres d'emploi et de stage, statistiques d'insertion agrégées.
 * Émet alumni.offer_published (module 16).
 */
@Module({
  imports: [DeliberationsModule, StudentsModule],
  controllers: [AlumniController, MyAlumniController],
  providers: [AlumniRepository, GraduatesService, AlumniService, OffersService],
})
export class AlumniModule {}
