import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  LIBRARY_FILE_MAX_BYTES,
  libraryListQuerySchema,
  libraryResourceSchema,
  uuidSchema,
  type LibraryListQuery,
  type LibraryResourceInput,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { LibraryPermissions as P } from './library.permissions';
import { LibraryService } from './library.service';

const idPipe = new ZodValidationPipe(uuidSchema);
type Uploads = { file?: UploadedImage[]; cover?: UploadedImage[] };
const uploads = FileFieldsInterceptor(
  [
    { name: 'file', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ],
  { limits: { fileSize: LIBRARY_FILE_MAX_BYTES, files: 2, fields: 12 } },
);

@Controller('library')
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @RequirePermission(P.read)
  @Get('overview')
  overview() {
    return this.library.overview();
  }

  @RequirePermission(P.read)
  @Get('resources')
  list(@Query(new ZodValidationPipe(libraryListQuerySchema)) query: LibraryListQuery) {
    return this.library.list(query);
  }

  @RequirePermission(P.manage)
  @Post('resources')
  @UseInterceptors(uploads)
  create(
    @Body(new ZodValidationPipe(libraryResourceSchema)) body: LibraryResourceInput,
    @UploadedFiles() files: Uploads | undefined,
  ) {
    return this.library.create(body, files?.file?.[0], files?.cover?.[0]);
  }

  @RequirePermission(P.read)
  @Get('resources/:id')
  get(@Param('id', idPipe) id: string) {
    return this.library.get(id);
  }

  @RequirePermission(P.manage)
  @Put('resources/:id')
  @UseInterceptors(uploads)
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(libraryResourceSchema)) body: LibraryResourceInput,
    @UploadedFiles() files: Uploads | undefined,
  ) {
    return this.library.update(id, body, files?.file?.[0], files?.cover?.[0]);
  }

  @RequirePermission(P.manage)
  @Delete('resources/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.library.remove(id);
  }

  /** Lecture en ligne des PDF ; les autres formats se téléchargent. Jamais d'URL publique. */
  @RequirePermission(P.read)
  @Get('resources/:id/file')
  async file(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    const file = await this.library.file(id);
    const pdf = file.mimeType === 'application/pdf';
    const name = file.fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
    res.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(file.buffer.length),
      'Content-Disposition': `${pdf ? 'inline' : 'attachment'}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': pdf ? "default-src 'none'" : "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
    });
    res.status(200).end(file.buffer);
  }

  @RequirePermission(P.read)
  @Get('resources/:id/cover')
  async cover(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.library.cover(id), 'private');
  }
}
