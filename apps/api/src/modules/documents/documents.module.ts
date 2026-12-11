import { Module } from '@nestjs/common';
import { InstitutionModule } from '../institution/institution.module';
import { DocumentsService } from './documents.service';
import { PdfRenderer } from './pdf-renderer';

/** Module 08 — documents : génération PDF sur papier à en-tête (modèles en base, QR et cartes à venir). */
@Module({
  imports: [InstitutionModule],
  providers: [PdfRenderer, DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
