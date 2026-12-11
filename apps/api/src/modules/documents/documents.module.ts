import { Module } from '@nestjs/common';
import { InstitutionModule } from '../institution/institution.module';
import { DocumentTemplatesController, PublicVerificationController } from './documents.controller';
import { DocumentsRepository } from './documents.repository';
import { DocumentsService } from './documents.service';
import { PdfRenderer } from './pdf-renderer';
import { DocumentRegistryService } from './registry.service';
import { DocumentTemplatesService } from './templates.service';

/**
 * Module 08 — moteur de documents : papier à en-tête, modèles personnalisables (D-30), registre des documents
 * émis avec numéro, empreinte et QR, vérification publique (D-31). Contrats publics : `DocumentsService`
 * (générer, émettre) et `DocumentRegistryService` (consulter, révoquer). Les documents des étudiants (certificats,
 * cartes, demandes) sont dans le module student-documents, qui dépend aussi du module 07.
 */
@Module({
  imports: [InstitutionModule],
  controllers: [DocumentTemplatesController, PublicVerificationController],
  providers: [
    PdfRenderer,
    DocumentsRepository,
    DocumentsService,
    DocumentTemplatesService,
    DocumentRegistryService,
  ],
  exports: [DocumentsService, DocumentRegistryService],
})
export class DocumentsModule {}
