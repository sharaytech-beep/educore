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
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { z } from 'zod';
import {
  attestationBatchSchema,
  deliberationJurySchema,
  deliberationListQuerySchema,
  deliberationSchema,
  deliberationSettingsSchema,
  juryDecisionSchema,
  promotionExportFormatSchema,
  promotionQuerySchema,
  reopenDeliberationSchema,
  revokeDeliberationDocumentsSchema,
  type RevokeDeliberationDocumentsInput,
  uuidSchema,
  type AttestationBatchInput,
  type DeliberationInput,
  type DeliberationJuryInput,
  type DeliberationListQuery,
  type DeliberationSettingsInput,
  type JuryDecisionInput,
  type PromotionExportFormat,
  type PromotionQuery,
  type ReopenDeliberationInput,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import { sendPdf } from '../../core/export/pdf';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { DeliberationDocumentsService } from './deliberations.documents';
import { PromotionExportService } from './deliberations.export';
import { DeliberationsPermissions as P } from './deliberations.permissions';
import { DeliberationsService } from './deliberations.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const listPipe = new ZodValidationPipe(z.enum(['admitted', 'others']));
const docPipe = new ZodValidationPipe(z.enum(['bulletin', 'attestation']));

@Controller('deliberation-settings')
export class DeliberationSettingsController {
  constructor(
    private readonly service: DeliberationsService,
    private readonly promotionExport: PromotionExportService,
  ) {}

  /** Format de l'export Excel des promotions (onglets, en-têtes, titres). */
  @RequirePermission(P.read)
  @Get('promotion-export')
  getPromotionExport() {
    return this.promotionExport.format();
  }

  @RequirePermission(P.manage)
  @Put('promotion-export')
  updatePromotionExport(
    @Body(new ZodValidationPipe(promotionExportFormatSchema)) body: PromotionExportFormat,
  ) {
    return this.promotionExport.updateFormat(body);
  }

  @RequirePermission(P.read)
  @Get()
  get() {
    return this.service.settings();
  }

  @RequirePermission(P.manage)
  @Put()
  update(@Body(new ZodValidationPipe(deliberationSettingsSchema)) body: DeliberationSettingsInput) {
    return this.service.updateSettings(body);
  }
}

@Controller('deliberations')
export class DeliberationsController {
  constructor(
    private readonly service: DeliberationsService,
    private readonly documents: DeliberationDocumentsService,
    private readonly promotionExport: PromotionExportService,
  ) {}

  /** Classeur Excel de la promotion (semestres, attestations, diplômes) au format de l'établissement. */
  @RequirePermission(P.manage)
  @Get(':id/promotion-export')
  async exportPromotion(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    const file = await this.promotionExport.export(id);
    const ascii = file.fileName.normalize('NFD').replace(/[^\w .-]+/g, '_');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.buffer);
  }

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(deliberationListQuerySchema)) query: DeliberationListQuery) {
    return this.service.list(query);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(deliberationSchema)) body: DeliberationInput) {
    return this.service.create(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.service.get(id);
  }

  @RequirePermission(P.manage)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', idPipe) id: string) {
    return this.service.remove(id);
  }

  @RequirePermission(P.manage)
  @Post(':id/advance')
  @HttpCode(HttpStatus.OK)
  advance(@Param('id', idPipe) id: string) {
    return this.service.advance(id);
  }

  @RequirePermission(P.manage)
  @Post(':id/back')
  @HttpCode(HttpStatus.OK)
  back(@Param('id', idPipe) id: string) {
    return this.service.back(id);
  }

  @RequirePermission(P.manage)
  @Post(':id/recompute')
  @HttpCode(HttpStatus.OK)
  recompute(@Param('id', idPipe) id: string) {
    return this.service.recompute(id);
  }

  @RequirePermission(P.manage)
  @Put(':id/jury')
  jury(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(deliberationJurySchema)) body: DeliberationJuryInput,
  ) {
    return this.service.setJury(id, body);
  }

  @RequirePermission(P.read)
  @Get(':id/sheet')
  sheet(@Param('id', idPipe) id: string) {
    return this.service.sheet(id);
  }

  @RequirePermission(P.validate)
  @Post(':id/validate')
  @HttpCode(HttpStatus.OK)
  validate(@Param('id', idPipe) id: string) {
    return this.service.validate(id);
  }

  @RequirePermission(P.publish)
  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@Param('id', idPipe) id: string) {
    return this.service.publish(id);
  }

  @RequirePermission(P.reopen)
  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  reopen(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(reopenDeliberationSchema)) body: ReopenDeliberationInput,
  ) {
    return this.documents.reopen(id, body.reason);
  }

  /** « Refaire » les relevés, attestations ou diplômes : révoqués avec le motif, ils reprennent leur numéro. */
  @RequirePermission(P.revokeDocuments)
  @Post(':id/documents-revoke')
  @HttpCode(HttpStatus.OK)
  revokeDocuments(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(revokeDeliberationDocumentsSchema))
    body: RevokeDeliberationDocumentsInput,
  ) {
    return this.documents.revokeIssued(id, body.kind, body.reason);
  }

  @RequirePermission(P.manage)
  @Get(':id/promotions')
  promotions(
    @Param('id', idPipe) id: string,
    @Query(new ZodValidationPipe(promotionQuerySchema)) query: PromotionQuery,
  ) {
    return this.service.promotions(id, query.academicYearId);
  }

  /** Procès-verbal (émis une fois, numéroté). */
  @RequirePermission(P.manage)
  @Post(':id/minutes')
  @HttpCode(HttpStatus.OK)
  minutes(@Param('id', idPipe) id: string) {
    return this.documents.minutes(id);
  }

  @RequirePermission(P.manage)
  @Get(':id/minutes/file')
  async minutesFile(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.documents.minutesFile(id), 'inline');
  }

  /** Relevés de toute la classe en un seul PDF. */
  @RequirePermission(P.manage)
  @Post(':id/bulletins')
  async bulletins(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    const sheet = await this.documents.classBulletins(id);
    res.setHeader('X-Documents-Count', String(sheet.count));
    sendPdf(res, sheet, 'attachment');
  }

  /** Attestations de réussite de la promotion (délibération annuelle) : admis classés par moyenne de cursus. */
  @RequirePermission(P.manage)
  @Get(':id/attestations')
  attestations(@Param('id', idPipe) id: string) {
    return this.documents.cursusDocuments(id, 'attestation');
  }

  /** Émission des attestations choisies, en un seul PDF. */
  @RequirePermission(P.manage)
  @Post(':id/attestations')
  async issueAttestations(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(attestationBatchSchema)) body: AttestationBatchInput,
    @Res() res: Response,
  ): Promise<void> {
    const sheet = await this.documents.issueCursusDocuments(id, 'attestation', body);
    res.setHeader('X-Documents-Count', String(sheet.count));
    sendPdf(res, sheet, 'attachment');
  }

  /** Diplômes de la promotion (délibération annuelle du dernier niveau) : admis classés par moyenne de cursus. */
  @RequirePermission(P.manage)
  @Get(':id/diplomas')
  diplomas(@Param('id', idPipe) id: string) {
    return this.documents.cursusDocuments(id, 'diploma');
  }

  /** Émission des diplômes choisis, en un seul PDF (A4 paysage). */
  @RequirePermission(P.manage)
  @Post(':id/diplomas')
  async issueDiplomas(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(attestationBatchSchema)) body: AttestationBatchInput,
    @Res() res: Response,
  ): Promise<void> {
    const sheet = await this.documents.issueCursusDocuments(id, 'diploma', body);
    res.setHeader('X-Documents-Count', String(sheet.count));
    sendPdf(res, sheet, 'attachment');
  }

  @RequirePermission(P.read)
  @Get(':id/lists/:which')
  async list_(
    @Param('id', idPipe) id: string,
    @Param('which', listPipe) which: 'admitted' | 'others',
    @Res() res: Response,
  ): Promise<void> {
    sendPdf(res, await this.documents.list(id, which), 'attachment');
  }
}

@Controller('deliberation-results')
export class DeliberationResultsController {
  constructor(
    private readonly service: DeliberationsService,
    private readonly documents: DeliberationDocumentsService,
  ) {}

  @RequirePermission(P.manage)
  @Patch(':id')
  decide(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(juryDecisionSchema)) body: JuryDecisionInput,
  ) {
    return this.service.decide(id, body);
  }

  /** Notes d'un étudiant pour un semestre : direction, ou l'étudiant (et ses tuteurs) pour un résultat publié. */
  @RequirePermission(P.studentRead)
  @Get(':id/marks')
  marks(@Param('id', idPipe) id: string) {
    return this.documents.marks(id);
  }

  @RequirePermission(P.read)
  @Get(':id/changes')
  changes(@Param('id', idPipe) id: string) {
    return this.service.changes(id);
  }

  /** Émission (direction) d'un relevé ou d'une attestation. */
  @RequirePermission(P.manage)
  @Post(':id/documents/:kind')
  @HttpCode(HttpStatus.OK)
  issue(@Param('id', idPipe) id: string, @Param('kind', docPipe) kind: 'bulletin' | 'attestation') {
    return this.documents.issueResultDocument(id, kind);
  }

  /** Téléchargement : direction, ou l'étudiant (et ses tuteurs) pour un résultat publié. */
  @RequirePermission(P.studentRead)
  @Get(':id/documents/:kind/file')
  async file(
    @Param('id', idPipe) id: string,
    @Param('kind', docPipe) kind: 'bulletin' | 'attestation',
    @Res() res: Response,
  ): Promise<void> {
    sendPdf(res, await this.documents.resultFile(id, kind, false), 'inline');
  }
}

@Controller('students')
export class StudentResultsController {
  constructor(private readonly service: DeliberationsService) {}

  @RequirePermission(P.studentRead)
  @Get(':id/results')
  results(@Param('id', idPipe) id: string) {
    return this.service.studentResults(id);
  }
}
