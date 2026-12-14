import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MAX_IMAGE_BYTES,
  updateInstitutionSchema,
  type UpdateInstitutionInput,
} from '@educore/validation';
import type { Response } from 'express';
import { Authenticated, RequirePermission } from '../../core/auth/decorators';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from './file-response';
import { SettingsService } from './settings.service';

/** Taille maximale lue par multer : au-delà, la requête est refusée avant même d'être chargée en mémoire. */
export const imageUpload = () =>
  FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 5 } });

@Controller('institution')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @RequirePermission('institution.settings.read')
  @Get()
  get() {
    return this.settings.get();
  }

  @RequirePermission('institution.settings.update')
  @Patch()
  update(@Body(new ZodValidationPipe(updateInstitutionSchema)) body: UpdateInstitutionInput) {
    return this.settings.update(body);
  }

  /** Logo et emblème : visibles par tout membre de l'établissement (interface, documents). */
  @Authenticated()
  @Get('logo')
  async logo(@Res() res: Response): Promise<void> {
    sendFile(res, await this.settings.image('logo'), 'private');
  }

  @RequirePermission('institution.settings.update')
  @Post('logo')
  @UseInterceptors(imageUpload())
  setLogo(@UploadedFile() file: UploadedImage | undefined) {
    return this.settings.setImage('logo', file);
  }

  @RequirePermission('institution.settings.update')
  @Delete('logo')
  removeLogo() {
    return this.settings.removeImage('logo');
  }

  @Authenticated()
  @Get('emblem')
  async emblem(@Res() res: Response): Promise<void> {
    sendFile(res, await this.settings.image('emblem'), 'private');
  }

  @RequirePermission('institution.settings.update')
  @Post('emblem')
  @UseInterceptors(imageUpload())
  setEmblem(@UploadedFile() file: UploadedImage | undefined) {
    return this.settings.setImage('emblem', file);
  }

  @RequirePermission('institution.settings.update')
  @Delete('emblem')
  removeEmblem() {
    return this.settings.removeImage('emblem');
  }

  /** Fonds de la carte d'étudiant (D-99) : lus par ceux qui gèrent les paramètres ou les modèles. */
  @RequirePermission('institution.settings.read')
  @Get('card-front')
  async cardFront(@Res() res: Response): Promise<void> {
    sendFile(res, await this.settings.image('cardFront'), 'private');
  }

  @RequirePermission('institution.settings.update')
  @Post('card-front')
  @UseInterceptors(imageUpload())
  setCardFront(@UploadedFile() file: UploadedImage | undefined) {
    return this.settings.setImage('cardFront', file);
  }

  @RequirePermission('institution.settings.update')
  @Delete('card-front')
  removeCardFront() {
    return this.settings.removeImage('cardFront');
  }

  @RequirePermission('institution.settings.read')
  @Get('card-back')
  async cardBack(@Res() res: Response): Promise<void> {
    sendFile(res, await this.settings.image('cardBack'), 'private');
  }

  @RequirePermission('institution.settings.update')
  @Post('card-back')
  @UseInterceptors(imageUpload())
  setCardBack(@UploadedFile() file: UploadedImage | undefined) {
    return this.settings.setImage('cardBack', file);
  }

  @RequirePermission('institution.settings.update')
  @Delete('card-back')
  removeCardBack() {
    return this.settings.removeImage('cardBack');
  }
}
