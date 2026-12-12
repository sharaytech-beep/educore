import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import {
  compareQuerySchema,
  REPORT_CATEGORIES,
  REPORT_EXPORT_FORMATS,
  reportQuerySchema,
  type CompareDto,
  type CompareQuery,
  type IndicatorDefinitionDto,
  type ReportCategory,
  type ReportDto,
  type ReportExportFormat,
  type ReportQuery,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { Authenticated, RequirePermission } from '../../core/auth/decorators';
import { sendPdf } from '../../core/export/pdf';
import { sendXlsxBuffer } from '../../core/export/xlsx';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { ReportingExports } from './reporting.exports';
import { ReportingPermissions as P } from './reporting.permissions';
import { ReportingService } from './reporting.service';

const categoryPipe = new ZodValidationPipe(
  z.enum(REPORT_CATEGORIES, { error: 'Rapport inconnu.' }),
);
const formatPipe = new ZodValidationPipe(
  z.enum(REPORT_EXPORT_FORMATS, { error: 'Format attendu : xlsx ou pdf.' }),
);
const reportPipe = new ZodValidationPipe(reportQuerySchema);
const comparePipe = new ZodValidationPipe(compareQuerySchema);

function filtersOf(q: ReportQuery) {
  return {
    academicYearId: q.academicYearId,
    campusId: q.campusId,
    programId: q.programId,
    levelId: q.levelId,
    from: q.from,
    to: q.to,
  };
}

/**
 * Module 18 : rapports administratifs, pédagogiques et financiers, comparatifs annuels et exports. Chaque
 * rapport ne contient que les indicateurs autorisés (la permission de la catégorie est vérifiée par le service).
 */
@Controller('reporting')
export class ReportingController {
  constructor(
    private readonly reporting: ReportingService,
    private readonly exports: ReportingExports,
  ) {}

  @Authenticated()
  @Get('indicators')
  indicators(): IndicatorDefinitionDto[] {
    return this.reporting.catalogue();
  }

  @Authenticated()
  @Get('reports/:category')
  report(
    @Param('category', categoryPipe) category: ReportCategory,
    @Query(reportPipe) query: ReportQuery,
  ): Promise<ReportDto> {
    return this.reporting.report(category, filtersOf(query), query.refresh ?? false);
  }

  @RequirePermission(P.export)
  @Get('reports/:category/export/:format')
  async export(
    @Param('category', categoryPipe) category: ReportCategory,
    @Param('format', formatPipe) format: ReportExportFormat,
    @Query(reportPipe) query: ReportQuery,
    @Res() res: Response,
  ): Promise<void> {
    const report = await this.reporting.report(category, filtersOf(query), false);
    if (format === 'pdf') {
      sendPdf(res, await this.exports.pdf(report));
    } else {
      const file = await this.exports.xlsx(report);
      sendXlsxBuffer(res, file.fileName, file.buffer);
    }
  }

  @Authenticated()
  @Get('compare')
  compare(@Query(comparePipe) query: CompareQuery): Promise<CompareDto> {
    return this.reporting.compare(query);
  }

  @RequirePermission(P.export)
  @Get('compare/export/:format')
  async compareExport(
    @Param('format', formatPipe) format: ReportExportFormat,
    @Query(comparePipe) query: CompareQuery,
    @Res() res: Response,
  ): Promise<void> {
    const dto = await this.reporting.compare(query);
    if (format === 'pdf') {
      sendPdf(res, await this.exports.comparePdf(dto));
    } else {
      const file = await this.exports.compareXlsx(dto);
      sendXlsxBuffer(res, file.fileName, file.buffer);
    }
  }
}
