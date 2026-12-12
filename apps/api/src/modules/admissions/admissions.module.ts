import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { AcademicsModule } from '../academics/academics.module';
import { DocumentsModule } from '../documents/documents.module';
import { CommunicationModule } from '../communication/communication.module';
import { InstitutionModule } from '../institution/institution.module';
import {
  ApplicationsController,
  CampaignsController,
  PublicAdmissionsController,
  RequiredDocumentsController,
} from './admissions.controller';
import { AdmissionsContract } from './admissions.contract';
import { AdmissionsLetters } from './admissions.letters';
import { AdmissionsNotifier } from './admissions.notifier';
import { AdmissionsIndicators } from './admissions.indicators';
import { AdmissionsStatsRepository } from './admissions-stats.repository';
import { AdmissionsRepository } from './admissions.repository';
import { AdmissionsWorkspace } from './admissions.workspace';
import { ApplicantService } from './applicant.service';
import { ApplicationsService } from './applications.service';
import { CampaignsService } from './campaigns.service';

/**
 * Module 06 : campagnes d'admission, pièces exigées, candidatures en ligne, instruction par la commission,
 * décisions validées par une personne habilitée, lettres et conversion en inscription (événement admission.accepted).
 * Contrat public : `AdmissionsContract` ; les autres modules réagissent à ses événements (outbox domain_events).
 */
@Module({
  imports: [InstitutionModule, AcademicsModule, DocumentsModule, AuthModule, CommunicationModule],
  controllers: [
    CampaignsController,
    RequiredDocumentsController,
    ApplicationsController,
    PublicAdmissionsController,
  ],
  providers: [
    AdmissionsRepository,
    CampaignsService,
    ApplicationsService,
    ApplicantService,
    AdmissionsNotifier,
    AdmissionsLetters,
    AdmissionsWorkspace,
    AdmissionsContract,
    AdmissionsStatsRepository,
    AdmissionsIndicators,
  ],
  exports: [AdmissionsContract],
})
export class AdmissionsModule {}
