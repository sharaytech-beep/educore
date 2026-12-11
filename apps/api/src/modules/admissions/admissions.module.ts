import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { AcademicsModule } from '../academics/academics.module';
import { DocumentsModule } from '../documents/documents.module';
import { InstitutionModule } from '../institution/institution.module';
import {
  ApplicationsController,
  CampaignsController,
  PublicAdmissionsController,
  RequiredDocumentsController,
} from './admissions.controller';
import { AdmissionsLetters } from './admissions.letters';
import { AdmissionsNotifier } from './admissions.notifier';
import { AdmissionsRepository } from './admissions.repository';
import { AdmissionsWorkspace } from './admissions.workspace';
import { ApplicantService } from './applicant.service';
import { ApplicationsService } from './applications.service';
import { CampaignsService } from './campaigns.service';

/**
 * Module 06 : campagnes d'admission, pièces exigées, candidatures en ligne, instruction par la commission,
 * décisions validées par une personne habilitée, lettres et conversion en inscription (événement admission.accepted).
 * Pas de service public : les autres modules réagissent à ses événements (outbox domain_events).
 */
@Module({
  imports: [InstitutionModule, AcademicsModule, DocumentsModule, AuthModule],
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
  ],
})
export class AdmissionsModule {}
