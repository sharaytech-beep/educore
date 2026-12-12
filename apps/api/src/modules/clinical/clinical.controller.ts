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
} from '@nestjs/common';
import {
  careUnitSchema,
  competencyEvaluationSchema,
  competencyFrameworkSchema,
  logbookEntrySchema,
  logbookReviewSchema,
  rotationAssignSchema,
  rotationPlanSchema,
  uuidSchema,
  type CareUnitInput,
  type CompetencyEvaluationInput,
  type CompetencyFrameworkInput,
  type LogbookEntryInput,
  type LogbookReviewInput,
  type RotationAssignInput,
  type RotationPlanInput,
} from '@educore/validation';
import { RequirePermission } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { InternshipsPermissions } from '../internships/internships.permissions';
import { ClinicalPermissions as P } from './clinical.permissions';
import { ClinicalService } from './clinical.service';

const idPipe = new ZodValidationPipe(uuidSchema);

/** Module 20 — extension santé : /api/v1/clinical/… (services, rotations, référentiels, carnet de stage). */
@Controller('clinical')
export class ClinicalController {
  constructor(private readonly clinical: ClinicalService) {}

  // ─── Services hospitaliers ───

  @RequirePermission(P.facility)
  @Get('units')
  units(@Query('organizationId') organizationId?: string) {
    return this.clinical.units(organizationId ? uuidSchema.parse(organizationId) : undefined);
  }

  @RequirePermission(P.facility)
  @Post('units')
  createUnit(@Body(new ZodValidationPipe(careUnitSchema)) body: CareUnitInput) {
    return this.clinical.createUnit(body);
  }

  @RequirePermission(P.facility)
  @Put('units/:id')
  updateUnit(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(careUnitSchema)) body: CareUnitInput,
  ) {
    return this.clinical.updateUnit(id, body);
  }

  @RequirePermission(P.facility)
  @Delete('units/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeUnit(@Param('id', idPipe) id: string): Promise<void> {
    await this.clinical.removeUnit(id);
  }

  // ─── Rotations ───

  @RequirePermission(P.rotation)
  @Get('rotations')
  plans() {
    return this.clinical.plans();
  }

  @RequirePermission(P.rotation)
  @Post('rotations')
  createPlan(@Body(new ZodValidationPipe(rotationPlanSchema)) body: RotationPlanInput) {
    return this.clinical.createPlan(body);
  }

  @RequirePermission(P.rotation)
  @Get('rotations/:id')
  plan(@Param('id', idPipe) id: string) {
    return this.clinical.plan(id);
  }

  @RequirePermission(P.rotation)
  @Post('rotations/:id/auto')
  @HttpCode(HttpStatus.OK)
  auto(@Param('id', idPipe) id: string) {
    return this.clinical.autoAssign(id);
  }

  @RequirePermission(P.rotation)
  @Put('rotations/:id/assign')
  assign(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(rotationAssignSchema)) body: RotationAssignInput,
  ) {
    return this.clinical.assign(id, body);
  }

  @RequirePermission(P.rotation)
  @Post('rotations/:id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@Param('id', idPipe) id: string) {
    return this.clinical.publish(id);
  }

  // ─── Référentiels ───

  @RequirePermission(P.rotation)
  @Get('frameworks')
  frameworks() {
    return this.clinical.frameworks();
  }

  @RequirePermission(P.rotation)
  @Post('frameworks')
  createFramework(
    @Body(new ZodValidationPipe(competencyFrameworkSchema)) body: CompetencyFrameworkInput,
  ) {
    return this.clinical.createFramework(body);
  }

  @RequirePermission(P.validate)
  @Post('frameworks/:id/validate')
  @HttpCode(HttpStatus.OK)
  validateFramework(@Param('id', idPipe) id: string) {
    return this.clinical.validateFramework(id);
  }

  // ─── Carnet de stage (droits vérifiés par le service : étudiant, encadreur, direction) ───

  @RequirePermission(InternshipsPermissions.read)
  @Get('logbook/:internshipId')
  logbook(@Param('internshipId', idPipe) internshipId: string) {
    return this.clinical.logbook(internshipId);
  }

  @RequirePermission(P.declare)
  @Post('logbook/:internshipId/entries')
  declare(
    @Param('internshipId', idPipe) internshipId: string,
    @Body(new ZodValidationPipe(logbookEntrySchema)) body: LogbookEntryInput,
  ) {
    return this.clinical.declare(internshipId, body);
  }

  @RequirePermission(P.validate)
  @Post('logbook/entries/:entryId/review')
  @HttpCode(HttpStatus.OK)
  review(
    @Param('entryId', idPipe) entryId: string,
    @Body(new ZodValidationPipe(logbookReviewSchema)) body: LogbookReviewInput,
  ) {
    return this.clinical.review(entryId, body);
  }

  @RequirePermission(P.validate)
  @Post('logbook/:internshipId/competencies')
  @HttpCode(HttpStatus.OK)
  evaluate(
    @Param('internshipId', idPipe) internshipId: string,
    @Body(new ZodValidationPipe(competencyEvaluationSchema)) body: CompetencyEvaluationInput,
  ) {
    return this.clinical.evaluateCompetency(internshipId, body);
  }
}
