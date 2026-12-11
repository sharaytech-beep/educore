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
  assignmentListQuerySchema,
  assignmentSchema,
  cancelVacationSchema,
  hoursListQuerySchema,
  payVacationSchema,
  reviewHoursSchema,
  teacherContractSchema,
  teacherDocumentFieldsSchema,
  teacherListQuerySchema,
  teacherSchema,
  teachingHoursSchema,
  unavailabilitySchema,
  updateAssignmentSchema,
  updateTeacherSchema,
  unitResponsibleQuerySchema,
  unitResponsibleSchema,
  uuidSchema,
  vacationListQuerySchema,
  vacationPreviewSchema,
  weeklyAvailabilitySchema,
  type AssignmentInput,
  type UnitResponsibleInput,
  type UnitResponsibleQuery,
  type AssignmentListQuery,
  type CancelVacationInput,
  type HoursListQuery,
  type PayVacationInput,
  type ReviewHoursInput,
  type TeacherContractInput,
  type TeacherInput,
  type TeacherListQuery,
  type TeachingHoursInput,
  type UnavailabilityInput,
  type UpdateAssignmentInput,
  type UpdateTeacherInput,
  type VacationListQuery,
  type VacationPreviewInput,
  type WeeklyAvailabilityInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { RequirePermission } from '../../core/auth/decorators';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { AssignmentsService } from './assignments.service';
import { TeachersPermissions as P } from './teachers.permissions';
import { TeachersService } from './teachers.service';
import { VacationsService } from './vacations.service';
import { UnitResponsiblesService } from './unit-responsibles.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const yearQuery = new ZodValidationPipe(z.object({ academicYearId: uuidSchema.optional() }));

@Controller('teachers')
export class TeachersController {
  constructor(
    private readonly teachers: TeachersService,
    private readonly assignments: AssignmentsService,
  ) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(teacherListQuerySchema)) query: TeacherListQuery) {
    return this.teachers.list(query);
  }

  @RequirePermission(P.read)
  @Get('me')
  me() {
    return this.teachers.me();
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(teacherSchema)) body: TeacherInput) {
    return this.teachers.create(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.teachers.get(id);
  }

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateTeacherSchema)) body: UpdateTeacherInput,
  ) {
    return this.teachers.update(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.teachers.archive(id, true);
  }

  @RequirePermission(P.manage)
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.teachers.archive(id, false);
  }

  // ─── Pièces ───

  @RequirePermission(P.manage)
  @Post(':id/documents')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 5 } }),
  )
  addDocument(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(teacherDocumentFieldsSchema))
    body: z.infer<typeof teacherDocumentFieldsSchema>,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.teachers.addDocument(id, body, file);
  }

  @RequirePermission(P.read)
  @Get(':id/documents/:documentId/file')
  async documentFile(
    @Param('id', idPipe) id: string,
    @Param('documentId', idPipe) documentId: string,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.teachers.documentFile(id, documentId), 'no-store');
  }

  @RequirePermission(P.manage)
  @Delete(':id/documents/:documentId')
  removeDocument(@Param('id', idPipe) id: string, @Param('documentId', idPipe) documentId: string) {
    return this.teachers.removeDocument(id, documentId);
  }

  // ─── Contrats ───

  @RequirePermission(P.payroll)
  @Get(':id/contracts')
  contracts(@Param('id', idPipe) id: string) {
    return this.teachers.contracts(id);
  }

  @RequirePermission(P.contracts)
  @Post(':id/contracts')
  createContract(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(teacherContractSchema)) body: TeacherContractInput,
  ) {
    return this.teachers.createContract(id, body);
  }

  @RequirePermission(P.contracts)
  @Put(':id/contracts/:contractId')
  updateContract(
    @Param('id', idPipe) id: string,
    @Param('contractId', idPipe) contractId: string,
    @Body(new ZodValidationPipe(teacherContractSchema)) body: TeacherContractInput,
  ) {
    return this.teachers.updateContract(id, contractId, body);
  }

  @RequirePermission(P.contracts)
  @Delete(':id/contracts/:contractId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteContract(@Param('id', idPipe) id: string, @Param('contractId', idPipe) contractId: string) {
    return this.teachers.deleteContract(id, contractId);
  }

  // ─── Disponibilités ───

  @RequirePermission(P.read)
  @Get(':id/availability')
  availability(@Param('id', idPipe) id: string) {
    return this.teachers.availability(id);
  }

  @RequirePermission(P.availability)
  @Put(':id/availability')
  setWeekly(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(weeklyAvailabilitySchema)) body: WeeklyAvailabilityInput,
  ) {
    return this.teachers.setWeekly(id, body);
  }

  @RequirePermission(P.availability)
  @Post(':id/unavailabilities')
  addUnavailability(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(unavailabilitySchema)) body: UnavailabilityInput,
  ) {
    return this.teachers.addUnavailability(id, body);
  }

  @RequirePermission(P.availability)
  @Delete(':id/unavailabilities/:unavailabilityId')
  removeUnavailability(
    @Param('id', idPipe) id: string,
    @Param('unavailabilityId', idPipe) unavailabilityId: string,
  ) {
    return this.teachers.removeUnavailability(id, unavailabilityId);
  }

  // ─── Bilan horaire ───

  @RequirePermission(P.read)
  @Get(':id/workload')
  workload(@Param('id', idPipe) id: string, @Query(yearQuery) query: { academicYearId?: string }) {
    return this.assignments.workload(id, query.academicYearId);
  }
}

@Controller('teaching-assignments')
export class TeachingAssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(assignmentListQuerySchema)) query: AssignmentListQuery) {
    return this.assignments.list(query);
  }

  @RequirePermission(P.assignments)
  @Post()
  create(@Body(new ZodValidationPipe(assignmentSchema)) body: AssignmentInput) {
    return this.assignments.create(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.assignments.get(id);
  }

  @RequirePermission(P.assignments)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateAssignmentSchema)) body: UpdateAssignmentInput,
  ) {
    return this.assignments.update(id, body);
  }

  @RequirePermission(P.assignments)
  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  end(@Param('id', idPipe) id: string) {
    return this.assignments.end(id);
  }
}

/** Responsables d'UE d'une classe (D-52). */
@Controller('unit-responsibles')
export class UnitResponsiblesController {
  constructor(private readonly responsibles: UnitResponsiblesService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(unitResponsibleQuerySchema)) query: UnitResponsibleQuery) {
    return this.responsibles.list(query.classId);
  }

  @RequirePermission(P.assignments)
  @Put()
  set(@Body(new ZodValidationPipe(unitResponsibleSchema)) body: UnitResponsibleInput) {
    return this.responsibles.set(body);
  }
}

@Controller('teaching-hours')
export class TeachingHoursController {
  constructor(private readonly assignments: AssignmentsService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(hoursListQuerySchema)) query: HoursListQuery) {
    return this.assignments.listHours(query);
  }

  /** Déclaration : l'enseignant sur ses affectations, la direction des études pour tous (contrôle dans le service). */
  @RequirePermission(P.read)
  @Post()
  declare(@Body(new ZodValidationPipe(teachingHoursSchema)) body: TeachingHoursInput) {
    return this.assignments.declareHours(body);
  }

  @RequirePermission(P.validateHours)
  @Post('review')
  @HttpCode(HttpStatus.OK)
  review(@Body(new ZodValidationPipe(reviewHoursSchema)) body: ReviewHoursInput) {
    return this.assignments.reviewHours(body);
  }
}

@Controller('teacher-vacations')
export class TeacherVacationsController {
  constructor(private readonly vacations: VacationsService) {}

  @RequirePermission(P.payroll)
  @Get()
  list(@Query(new ZodValidationPipe(vacationListQuerySchema)) query: VacationListQuery) {
    return this.vacations.list(query);
  }

  @RequirePermission(P.validateHours)
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body(new ZodValidationPipe(vacationPreviewSchema)) body: VacationPreviewInput) {
    return this.vacations.preview(body);
  }

  @RequirePermission(P.validateHours)
  @Post()
  create(@Body(new ZodValidationPipe(vacationPreviewSchema)) body: VacationPreviewInput) {
    return this.vacations.create(body);
  }

  @RequirePermission(P.payroll)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.vacations.get(id);
  }

  /** Paiement constaté : comptabilité ou direction (teachers.contract.manage, D-35). */
  @RequirePermission(P.contracts)
  @Post(':id/pay')
  @HttpCode(HttpStatus.OK)
  pay(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(payVacationSchema)) body: PayVacationInput,
  ) {
    return this.vacations.pay(id, body);
  }

  @RequirePermission(P.validateHours)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cancelVacationSchema)) body: CancelVacationInput,
  ) {
    return this.vacations.cancel(id, body);
  }
}
