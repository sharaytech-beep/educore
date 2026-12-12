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
  internshipAttendanceSchema,
  internshipDefenseSchema,
  internshipEvaluationSchema,
  internshipListQuerySchema,
  internshipSchema,
  internshipStatusSchema,
  internshipValidateSchema,
  partnerListQuerySchema,
  partnerSchema,
  supervisorSchema,
  uuidSchema,
  type InternshipAttendanceInput,
  type InternshipDefenseInput,
  type InternshipEvaluationInput,
  type InternshipInput,
  type InternshipListQuery,
  type InternshipStatusInput,
  type InternshipValidateInput,
  type PartnerInput,
  type PartnerListQuery,
  type SupervisorInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { RequirePermission } from '../../core/auth/decorators';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { InternshipsPermissions as P } from './internships.permissions';
import { InternshipsService } from './internships.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const upload = (name: string, maxBytes: number) =>
  FileFieldsInterceptor([{ name, maxCount: 1 }], {
    limits: { fileSize: maxBytes, files: 1, fields: 20 },
  });
type Files = Record<string, UploadedImage[] | undefined> | undefined;
const accountSchema = z.object({ userId: uuidSchema.nullable() });

/** Module 21 — stages et entreprises : /api/v1/internships/… */
@Controller('internships')
export class InternshipsController {
  constructor(private readonly internships: InternshipsService) {}

  // ─── Partenaires ───

  @RequirePermission(P.read)
  @Get('partners')
  partners(@Query(new ZodValidationPipe(partnerListQuerySchema)) query: PartnerListQuery) {
    return this.internships.partners(query);
  }

  @RequirePermission(P.read)
  @Get('partners/:id')
  partner(@Param('id', idPipe) id: string) {
    return this.internships.partner(id);
  }

  @RequirePermission(P.manageCompanies)
  @Post('partners')
  @UseInterceptors(upload('agreement', 10 * 1024 * 1024))
  createPartner(
    @Body(new ZodValidationPipe(partnerSchema)) body: PartnerInput,
    @UploadedFiles() files: Files,
  ) {
    return this.internships.createPartner(body, files?.agreement?.[0]);
  }

  @RequirePermission(P.manageCompanies)
  @Put('partners/:id')
  @UseInterceptors(upload('agreement', 10 * 1024 * 1024))
  updatePartner(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(partnerSchema)) body: PartnerInput,
    @UploadedFiles() files: Files,
  ) {
    return this.internships.updatePartner(id, body, files?.agreement?.[0]);
  }

  @RequirePermission(P.manageCompanies)
  @Delete('partners/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removePartner(@Param('id', idPipe) id: string): Promise<void> {
    await this.internships.removePartner(id);
  }

  @RequirePermission(P.read)
  @Get('partners/:id/agreement')
  async agreement(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.internships.agreementFile(id), 'no-store');
  }

  // ─── Encadreurs ───

  @RequirePermission(P.read)
  @Get('supervisors')
  supervisors(@Query('organizationId') organizationId?: string) {
    return this.internships.supervisors(
      organizationId ? uuidSchema.parse(organizationId) : undefined,
    );
  }

  @RequirePermission(P.manageCompanies)
  @Post('supervisors')
  createSupervisor(@Body(new ZodValidationPipe(supervisorSchema)) body: SupervisorInput) {
    return this.internships.createSupervisor(body);
  }

  @RequirePermission(P.manageCompanies)
  @Put('supervisors/:id')
  updateSupervisor(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(supervisorSchema)) body: SupervisorInput,
  ) {
    return this.internships.updateSupervisor(id, body);
  }

  @RequirePermission(P.manageCompanies)
  @Put('supervisors/:id/account')
  linkAccount(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(accountSchema)) body: { userId: string | null },
  ) {
    return this.internships.linkSupervisorAccount(id, body.userId);
  }

  @RequirePermission(P.manageCompanies)
  @Delete('supervisors/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeSupervisor(@Param('id', idPipe) id: string): Promise<void> {
    await this.internships.removeSupervisor(id);
  }

  // ─── Stages ───

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(internshipListQuerySchema)) query: InternshipListQuery) {
    return this.internships.list(query);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(internshipSchema)) body: InternshipInput) {
    return this.internships.create(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.internships.get(id);
  }

  @RequirePermission(P.manage)
  @Put(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(internshipSchema)) body: InternshipInput,
  ) {
    return this.internships.update(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  status(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(internshipStatusSchema)) body: InternshipStatusInput,
  ) {
    return this.internships.setStatus(id, body);
  }

  /** L'encadreur évalue son stagiaire (le service vérifie qu'il s'agit bien de son stagiaire). */
  @RequirePermission(P.read)
  @Post(':id/evaluation/supervisor')
  @HttpCode(HttpStatus.OK)
  evaluateSupervisor(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(internshipEvaluationSchema)) body: InternshipEvaluationInput,
  ) {
    return this.internships.evaluate(id, 'supervisor', body);
  }

  @RequirePermission(P.read)
  @Post(':id/evaluation/tutor')
  @HttpCode(HttpStatus.OK)
  evaluateTutor(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(internshipEvaluationSchema)) body: InternshipEvaluationInput,
  ) {
    return this.internships.evaluate(id, 'tutor', body);
  }

  @RequirePermission(P.manage)
  @Put(':id/defense')
  defense(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(internshipDefenseSchema)) body: InternshipDefenseInput,
  ) {
    return this.internships.setDefense(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/validate')
  @HttpCode(HttpStatus.OK)
  validate(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(internshipValidateSchema)) body: InternshipValidateInput,
  ) {
    return this.internships.validate(id, body);
  }

  @RequirePermission(P.read)
  @Post(':id/report')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(upload('report', 20 * 1024 * 1024))
  submitReport(@Param('id', idPipe) id: string, @UploadedFiles() files: Files) {
    return this.internships.submitReport(id, files?.report?.[0]);
  }

  @RequirePermission(P.read)
  @Get(':id/report')
  async report(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.internships.report(id), 'no-store');
  }

  @RequirePermission(P.read)
  @Get(':id/attendance')
  attendances(@Param('id', idPipe) id: string) {
    return this.internships.attendances(id);
  }

  @RequirePermission(P.read)
  @Post(':id/attendance')
  @HttpCode(HttpStatus.OK)
  recordAttendance(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(internshipAttendanceSchema)) body: InternshipAttendanceInput,
  ) {
    return this.internships.recordAttendance(id, body);
  }
}
