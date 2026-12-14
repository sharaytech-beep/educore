import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { historyImportAnalyzeSchema, type HistoryImportAnalyzeInput } from '@educore/validation';
import { RequirePermission } from '../../core/auth/decorators';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { DeliberationsPermissions as P } from './deliberations.permissions';
import { HistoryImportService } from './history-import.service';

/** Import d'une promotion (historique des notes) : docs/modules/24-import-promotions.md. */
@Controller('history-imports')
export class HistoryImportController {
  constructor(private readonly service: HistoryImportService) {}

  /** Analyse du classeur (aucune écriture) : correspondance, maquette déduite, anomalies, recalcul comparé. */
  @RequirePermission(P.historyImport)
  @Post('analyze')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 5 } }),
  )
  analyze(
    @UploadedFile() file: UploadedImage | undefined,
    @Body(new ZodValidationPipe(historyImportAnalyzeSchema)) body: HistoryImportAnalyzeInput,
  ) {
    return this.service.analyze(file, body);
  }
}
