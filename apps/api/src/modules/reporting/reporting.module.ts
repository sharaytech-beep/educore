import { Module } from '@nestjs/common';
import { AcademicsModule } from '../academics/academics.module';
import { DocumentsModule } from '../documents/documents.module';
import { InstitutionModule } from '../institution/institution.module';
import { ReportingController } from './reporting.controller';
import { ReportingExports } from './reporting.exports';
import { ReportingRepository } from './reporting.repository';
import { ReportingService } from './reporting.service';

/**
 * Module 18 : reporting et statistiques. Les indicateurs sont déclarés par les modules propriétaires des données
 * dans le registre de l'espace de travail ; ce module les sert (rapports, comparatifs, exports, tableau de bord).
 * Contrat public : `ReportingService`.
 */
@Module({
  imports: [InstitutionModule, AcademicsModule, DocumentsModule],
  controllers: [ReportingController],
  providers: [ReportingRepository, ReportingService, ReportingExports],
  exports: [ReportingService],
})
export class ReportingModule {}
