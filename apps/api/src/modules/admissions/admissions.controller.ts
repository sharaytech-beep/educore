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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ADMISSION_LETTERS,
  APPLICATION_STATUS_LABELS,
  applicantRegisterSchema,
  quickApplicationSchema,
  applicationDraftSchema,
  applicationListQuerySchema,
  assignReviewersSchema,
  campaignListQuerySchema,
  campaignProgramsSchema,
  campaignSchema,
  changeStatusSchema,
  confirmFeeSchema,
  letterSchema,
  proposeDecisionSchema,
  requiredDocumentSchema,
  reviewDocumentSchema,
  reviewSchema,
  startApplicationSchema,
  updateCampaignSchema,
  updateRequiredDocumentSchema,
  uuidSchema,
  validateDecisionSchema,
  withdrawSchema,
  type AdmissionLetter,
  type ApplicantRegisterInput,
  type QuickApplicationInput,
  type ApplicationDraftInput,
  type ApplicationListQuery,
  type AssignReviewersInput,
  type CampaignInput,
  type CampaignListQuery,
  type CampaignProgramsInput,
  type ChangeStatusInput,
  type ConfirmFeeInput,
  type LetterInput,
  type ProposeDecisionInput,
  type RequiredDocumentInput,
  type ReviewDocumentInput,
  type ReviewInput,
  type UpdateCampaignInput,
  type UpdateRequiredDocumentInput,
  type ValidateDecisionInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentAuth, type AuthInfo } from '../../core/auth/auth.guard';
import { Authenticated, Public, RequirePermission } from '../../core/auth/decorators';
import { ApiException } from '../../core/errors/api-exception';
import { sendPdf } from '../../core/export/pdf';
import { MAX_EXPORT_ROWS, sendXlsx } from '../../core/export/xlsx';
import { RateLimit } from '../../core/rate-limit/rate-limit';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import type { UploadedImage } from '../../core/storage/storage.service';
import { sendFile } from '../institution/file-response';
import { AdmissionsPermissions as P } from './admissions.permissions';
import { ApplicantService } from './applicant.service';
import { ApplicationsService } from './applications.service';
import { CampaignsService } from './campaigns.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const slugPipe = new ZodValidationPipe(
  z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/, 'Adresse invalide.'),
);
const letterPipe = new ZodValidationPipe(z.enum(ADMISSION_LETTERS));
const programQuery = new ZodValidationPipe(z.object({ programId: uuidSchema.optional() }));

/** Pièce justificative : la limite fine (par pièce) est appliquée par le service ; multer coupe au-delà de 20 Mo. */
const documentUpload = () =>
  FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 5 } });

@Controller('admission-campaigns')
export class CampaignsController {
  constructor(
    private readonly campaigns: CampaignsService,
    private readonly applications: ApplicationsService,
  ) {}

  @RequirePermission(P.campaignRead)
  @Get()
  list(@Query(new ZodValidationPipe(campaignListQuerySchema)) query: CampaignListQuery) {
    return this.campaigns.list(query);
  }

  @RequirePermission(P.campaignRead)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.campaigns.get(id);
  }

  @RequirePermission(P.campaignManage)
  @Post()
  create(@Body(new ZodValidationPipe(campaignSchema)) body: CampaignInput) {
    return this.campaigns.create(body);
  }

  @RequirePermission(P.campaignManage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateCampaignSchema)) body: UpdateCampaignInput,
  ) {
    return this.campaigns.update(id, body);
  }

  @RequirePermission(P.campaignManage)
  @Put(':id/programs')
  setPrograms(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(campaignProgramsSchema)) body: CampaignProgramsInput,
  ) {
    return this.campaigns.setPrograms(id, body);
  }

  @RequirePermission(P.campaignManage)
  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@Param('id', idPipe) id: string) {
    return this.campaigns.setStatus(id, 'published');
  }

  @RequirePermission(P.campaignManage)
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('id', idPipe) id: string) {
    return this.campaigns.setStatus(id, 'closed');
  }

  @RequirePermission(P.campaignManage)
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.campaigns.setStatus(id, 'archived');
  }

  /** Liste des admis, par formation (PDF). */
  @RequirePermission(P.read)
  @Get(':id/admitted.pdf')
  async admitted(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.applications.admittedList(id));
  }
}

@Controller('required-documents')
export class RequiredDocumentsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @RequirePermission(P.campaignRead)
  @Get()
  list(@Query(programQuery) query: { programId?: string }) {
    return this.campaigns.listDocuments(query.programId);
  }

  @RequirePermission(P.campaignManage)
  @Post()
  create(@Body(new ZodValidationPipe(requiredDocumentSchema)) body: RequiredDocumentInput) {
    return this.campaigns.createDocument(body);
  }

  @RequirePermission(P.campaignManage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateRequiredDocumentSchema)) body: UpdateRequiredDocumentInput,
  ) {
    return this.campaigns.updateDocument(id, body);
  }

  @RequirePermission(P.campaignManage)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', idPipe) id: string) {
    return this.campaigns.removeDocument(id);
  }
}

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(applicationListQuerySchema)) query: ApplicationListQuery) {
    return this.applications.list(query);
  }

  @RequirePermission(P.read)
  @Get('export')
  async export(
    @Query(new ZodValidationPipe(applicationListQuerySchema)) query: ApplicationListQuery,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.applications.list({ ...query, page: 1, pageSize: MAX_EXPORT_ROWS });
    if (result.meta.total > MAX_EXPORT_ROWS) {
      throw new ApiException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'EXPORT_TOO_LARGE',
        `L'export est limité à ${MAX_EXPORT_ROWS.toLocaleString('fr-SN')} lignes : précisez les filtres.`,
      );
    }
    await sendXlsx(
      res,
      'candidatures',
      'Candidatures',
      [
        { header: 'Dossier', width: 18, value: (a) => a.number ?? '' },
        { header: 'Nom', width: 22, value: (a) => a.lastName },
        { header: 'Prénom', width: 22, value: (a) => a.firstName },
        { header: 'E-mail', width: 30, value: (a) => a.email },
        { header: 'Téléphone', width: 16, value: (a) => a.phone ?? '' },
        { header: 'Campagne', width: 28, value: (a) => a.campaignTitle },
        { header: 'Formation', width: 30, value: (a) => a.programName ?? '' },
        { header: 'Statut', width: 20, value: (a) => APPLICATION_STATUS_LABELS[a.status] },
        { header: 'Déposé le', width: 14, value: (a) => a.submittedAt?.slice(0, 10) ?? '' },
        { header: 'Frais (FCFA)', width: 14, value: (a) => Number(a.feeAmount) },
        { header: 'Frais payés', width: 12, value: (a) => (a.feePaid ? 'Oui' : 'Non') },
      ],
      result.data,
    );
  }

  /** Personnes pouvant évaluer les dossiers (affectation). */
  @RequirePermission(P.updateStatus)
  @Get('reviewer-options')
  reviewerOptions() {
    return this.applications.reviewerOptions();
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.applications.get(id);
  }

  @RequirePermission(P.updateStatus)
  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  changeStatus(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(changeStatusSchema)) body: ChangeStatusInput,
  ) {
    return this.applications.changeStatus(id, body);
  }

  @RequirePermission(P.read)
  @Get(':id/documents/:documentId/file')
  async documentFile(
    @Param('id', idPipe) id: string,
    @Param('documentId', idPipe) documentId: string,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.applications.documentFile(id, documentId), 'no-store');
  }

  @RequirePermission(P.updateStatus)
  @Post(':id/documents/:documentId/review')
  @HttpCode(HttpStatus.OK)
  reviewDocument(
    @Param('id', idPipe) id: string,
    @Param('documentId', idPipe) documentId: string,
    @Body(new ZodValidationPipe(reviewDocumentSchema)) body: ReviewDocumentInput,
  ) {
    return this.applications.reviewDocument(id, documentId, body);
  }

  @RequirePermission(P.confirmFee)
  @Post(':id/fee')
  @HttpCode(HttpStatus.OK)
  confirmFee(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(confirmFeeSchema)) body: ConfirmFeeInput,
  ) {
    return this.applications.confirmFee(id, body);
  }

  @RequirePermission(P.updateStatus)
  @Put(':id/reviewers')
  assignReviewers(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(assignReviewersSchema)) body: AssignReviewersInput,
  ) {
    return this.applications.assignReviewers(id, body);
  }

  @RequirePermission(P.review)
  @Put(':id/my-review')
  saveMyReview(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(reviewSchema)) body: ReviewInput,
  ) {
    return this.applications.saveMyReview(id, body);
  }

  @RequirePermission(P.updateStatus)
  @Post(':id/decision')
  @HttpCode(HttpStatus.OK)
  proposeDecision(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(proposeDecisionSchema)) body: ProposeDecisionInput,
  ) {
    return this.applications.proposeDecision(id, body);
  }

  @RequirePermission(P.validateDecision)
  @Post(':id/decision/validate')
  @HttpCode(HttpStatus.OK)
  validateDecision(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(validateDecisionSchema)) body: ValidateDecisionInput,
  ) {
    return this.applications.validateDecision(id, body);
  }

  /** Inscrit le candidat admis (idempotent). */
  @RequirePermission(P.convert)
  @Post(':id/convert')
  @HttpCode(HttpStatus.OK)
  convert(@Param('id', idPipe) id: string) {
    return this.applications.convert(id);
  }

  @RequirePermission(P.updateStatus)
  @Post(':id/letters/:kind')
  @HttpCode(HttpStatus.OK)
  async letter(
    @Param('id', idPipe) id: string,
    @Param('kind', letterPipe) kind: AdmissionLetter,
    @Body(new ZodValidationPipe(letterSchema)) body: LetterInput,
    @Res() res: Response,
  ): Promise<void> {
    sendPdf(res, await this.applications.letter(id, kind, body));
  }
}

/**
 * Espace candidat : /api/v1/public/admissions/:slug/…. Les campagnes et la création de compte sont publiques ; le
 * reste demande une session (compte candidat, sans appartenance à l'établissement).
 */
@Controller('public/admissions/:slug')
export class PublicAdmissionsController {
  constructor(private readonly applicant: ApplicantService) {}

  @Public()
  @Get()
  info(@Param('slug', slugPipe) slug: string) {
    return this.applicant.publicInfo(slug);
  }

  @Public()
  @Get('logo')
  async logo(@Param('slug', slugPipe) slug: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.applicant.logo(slug), 'private');
  }

  @Public()
  @RateLimit(5, 3600)
  @Post('register')
  @HttpCode(HttpStatus.OK)
  register(
    @Param('slug', slugPipe) slug: string,
    @Body(new ZodValidationPipe(applicantRegisterSchema)) body: ApplicantRegisterInput,
  ) {
    return this.applicant.register(slug, body);
  }

  /** Demande d'admission rapide (formulaire du site) : compte créé avec l'e-mail, dossier déposé aussitôt. */
  @Public()
  @RateLimit(5, 3600)
  @Post('quick-apply')
  @HttpCode(HttpStatus.OK)
  quickApply(
    @Param('slug', slugPipe) slug: string,
    @Body(new ZodValidationPipe(quickApplicationSchema)) body: QuickApplicationInput,
  ) {
    return this.applicant.quickApply(slug, body);
  }

  @Authenticated()
  @Get('applications')
  mine(@Param('slug', slugPipe) slug: string, @CurrentAuth() auth: AuthInfo) {
    return this.applicant.myApplications(slug, auth.user);
  }

  @Authenticated()
  @RateLimit(20, 3600)
  @Post('applications')
  start(
    @Param('slug', slugPipe) slug: string,
    @CurrentAuth() auth: AuthInfo,
    @Body(new ZodValidationPipe(startApplicationSchema)) body: { campaignId: string },
  ) {
    return this.applicant.start(slug, auth.user, body.campaignId);
  }

  @Authenticated()
  @Get('applications/:id')
  get(
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
    @CurrentAuth() auth: AuthInfo,
  ) {
    return this.applicant.get(slug, auth.user, id);
  }

  @Authenticated()
  @Patch('applications/:id')
  update(
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
    @CurrentAuth() auth: AuthInfo,
    @Body(new ZodValidationPipe(applicationDraftSchema)) body: ApplicationDraftInput,
  ) {
    return this.applicant.updateDraft(slug, auth.user, id, body);
  }

  @Authenticated()
  @RateLimit(60, 3600)
  @Post('applications/:id/documents/:requiredDocumentId')
  @UseInterceptors(documentUpload())
  upload(
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
    @Param('requiredDocumentId', idPipe) requiredDocumentId: string,
    @CurrentAuth() auth: AuthInfo,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.applicant.uploadDocument(slug, auth.user, id, requiredDocumentId, file);
  }

  @Authenticated()
  @Delete('applications/:id/documents/:documentId')
  removeDocument(
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
    @Param('documentId', idPipe) documentId: string,
    @CurrentAuth() auth: AuthInfo,
  ) {
    return this.applicant.removeDocument(slug, auth.user, id, documentId);
  }

  @Authenticated()
  @Get('applications/:id/documents/:documentId/file')
  async documentFile(
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
    @Param('documentId', idPipe) documentId: string,
    @CurrentAuth() auth: AuthInfo,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.applicant.documentFile(slug, auth.user, id, documentId), 'no-store');
  }

  @Authenticated()
  @Post('applications/:id/submit')
  @HttpCode(HttpStatus.OK)
  submit(
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
    @CurrentAuth() auth: AuthInfo,
  ) {
    return this.applicant.submit(slug, auth.user, id);
  }

  @Authenticated()
  @Post('applications/:id/withdraw')
  @HttpCode(HttpStatus.OK)
  withdraw(
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
    @CurrentAuth() auth: AuthInfo,
    @Body(new ZodValidationPipe(withdrawSchema)) body: { reason?: string | null },
  ) {
    return this.applicant.withdraw(slug, auth.user, id, body.reason ?? null);
  }

  @Authenticated()
  @Get('applications/:id/acknowledgement.pdf')
  async acknowledgement(
    @Param('slug', slugPipe) slug: string,
    @Param('id', idPipe) id: string,
    @CurrentAuth() auth: AuthInfo,
    @Res() res: Response,
  ): Promise<void> {
    sendPdf(res, await this.applicant.acknowledgement(slug, auth.user, id));
  }
}
