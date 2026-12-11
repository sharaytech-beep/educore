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
}
