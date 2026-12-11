import { Body, Controller, Delete, Get, Param, Post, Put, Res } from '@nestjs/common';
import { documentTemplateInputSchema, type DocumentTemplateInput } from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { Public, RequirePermission } from '../../core/auth/decorators';
import { sendPdf } from '../../core/export/pdf';
import { RateLimit } from '../../core/rate-limit/rate-limit';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { DocumentsPermissions as P } from './documents.permissions';
import { DocumentRegistryService } from './registry.service';
import { DocumentTemplatesService } from './templates.service';

const keyPipe = new ZodValidationPipe(
  z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, 'Modèle invalide.'),
);
const templatePipe = new ZodValidationPipe(documentTemplateInputSchema);

/** Modèles de documents personnalisables (PRD module 15 « Personnalisation »). */
@Controller('document-templates')
export class DocumentTemplatesController {
  constructor(private readonly templates: DocumentTemplatesService) {}

  @RequirePermission(P.manageTemplates)
  @Get()
  list() {
    return this.templates.list();
  }

  @RequirePermission(P.manageTemplates)
  @Get(':key')
  get(@Param('key', keyPipe) key: string) {
    return this.templates.get(key);
  }

  @RequirePermission(P.manageTemplates)
  @Put(':key')
  save(@Param('key', keyPipe) key: string, @Body(templatePipe) body: DocumentTemplateInput) {
    return this.templates.save(key, body);
  }

  /** Retire la personnalisation : le modèle par défaut s'applique de nouveau. */
  @RequirePermission(P.manageTemplates)
  @Delete(':key')
  reset(@Param('key', keyPipe) key: string) {
    return this.templates.reset(key);
  }

  /** Aperçu PDF (spécimen) du modèle enregistré. */
  @RequirePermission(P.manageTemplates)
  @Get(':key/preview')
  async preview(@Param('key', keyPipe) key: string, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.templates.preview(key), 'inline');
  }

  /** Aperçu PDF (spécimen) du texte en cours de modification, sans l'enregistrer. */
  @RequirePermission(P.manageTemplates)
  @Post(':key/preview')
  async previewDraft(
    @Param('key', keyPipe) key: string,
    @Body(templatePipe) body: DocumentTemplateInput,
    @Res() res: Response,
  ): Promise<void> {
    sendPdf(res, await this.templates.preview(key, body), 'inline');
  }
}

/**
 * Vérification publique d'un document (QR → /verifier/<code>). Sans session ; débit limité par adresse IP pour
 * empêcher l'énumération des codes (D-31).
 */
@Controller('public/verify')
export class PublicVerificationController {
  constructor(private readonly registry: DocumentRegistryService) {}

  @Public()
  @RateLimit(30, 60)
  @Get(':code')
  verify(@Param('code', new ZodValidationPipe(z.string().max(64))) code: string) {
    return this.registry.verify(code);
  }
}
