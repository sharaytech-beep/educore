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

  /** Logo : visible par tout membre de l'établissement (header, documents). */
  @Authenticated()
  @Get('logo')
  async logo(@Res() res: Response): Promise<void> {
    sendFile(res, await this.settings.logo(), 'private');
  }

  @RequirePermission('institution.settings.update')
  @Post('logo')
  @UseInterceptors(imageUpload())
  setLogo(@UploadedFile() file: UploadedImage | undefined) {
    return this.settings.setLogo(file);
  }

  @RequirePermission('institution.settings.update')
  @Delete('logo')
  removeLogo() {
    return this.settings.removeLogo();
  }
}
