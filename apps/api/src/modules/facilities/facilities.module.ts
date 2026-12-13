import { Module } from '@nestjs/common';
import { InstitutionModule } from '../institution/institution.module';
import { EquipmentService } from './equipment.service';
import { FacilitiesController, IncidentsController } from './facilities.controller';
import { FacilitiesRepository } from './facilities.repository';
import { IncidentsService } from './incidents.service';
import { MaintenanceService } from './maintenance.service';

/**
 * Module 23b, infrastructures et équipements : inventaire du matériel (numéro d'inventaire, emplacement dans les
 * bâtiments et salles du module 02, attribution, état, historique), maintenance, signalement et traitement des
 * incidents. Émet facilities.incident_reported et facilities.incident_closed (module 16).
 */
@Module({
  imports: [InstitutionModule],
  controllers: [FacilitiesController, IncidentsController],
  providers: [FacilitiesRepository, EquipmentService, MaintenanceService, IncidentsService],
})
export class FacilitiesModule {}
