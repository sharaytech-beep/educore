import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  signatorySchema,
  updateSignatorySchema,
  uuidSchema,
  type SignatoryInput,
  type UpdateSignatoryInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { RequirePermission } from '../../core/auth/decorators';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from './file-response';
import { imageUpload } from './settings.controller';
import { SignatoriesService, type SignatoryFileKind } from './signatories.service';

const kindSchema = z.enum(['signature', 'stamp']);
const idPipe = new ZodValidationPipe(uuidSchema);
const kindPipe = new ZodValidationPipe(kindSchema);

@Controller('institution/signatories')
export class SignatoriesController {
  constructor(private readonly signatories: SignatoriesService) {}

  @RequirePermission('institution.signatory.manage')
  @Get()
  list() {
    return this.signatories.list();
  }

  @RequirePermission('institution.signatory.manage')
  @Post()
  create(@Body(new ZodValidationPipe(signatorySchema)) body: SignatoryInput) {
    return this.signatories.create(body);
  }

  @RequirePermission('institution.signatory.manage')
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateSignatorySchema)) body: UpdateSignatoryInput,
  ) {
    return this.signatories.update(id, body);
  }

  @RequirePermission('institution.signatory.manage')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.signatories.remove(id);
  }

  @RequirePermission('institution.signatory.manage')
  @Get(':id/:kind')
  async file(
    @Param('id', idPipe) id: string,
    @Param('kind', kindPipe) kind: SignatoryFileKind,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.signatories.file(id, kind), 'no-store');
  }

  @RequirePermission('institution.signatory.manage')
  @Post(':id/:kind')
  @UseInterceptors(imageUpload())
  setFile(
    @Param('id', idPipe) id: string,
    @Param('kind', kindPipe) kind: SignatoryFileKind,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.signatories.setFile(id, kind, file);
  }

  @RequirePermission('institution.signatory.manage')
  @Delete(':id/:kind')
  removeFile(@Param('id', idPipe) id: string, @Param('kind', kindPipe) kind: SignatoryFileKind) {
    return this.signatories.removeFile(id, kind);
  }
}
