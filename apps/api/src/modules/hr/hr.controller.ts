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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import {
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_CONTRACT_TYPE_LABELS,
  employeeAbsenceSchema,
  employeeDocumentFieldsSchema,
  employeeListQuerySchema,
  employeeSchema,
  employeeStatusSchema,
  employmentContractSchema,
  hrPositionSchema,
  isoDateSchema,
  leaveDecisionSchema,
  leaveListQuerySchema,
  leaveRequestSchema,
  leaveTypeSchema,
  payrollItemSchema,
  payrollPeriodSchema,
  publicHolidaySchema,
  uuidSchema,
  type EmployeeAbsenceInput,
  type EmployeeInput,
  type EmployeeListQuery,
  type EmployeeStatusInput,
  type EmploymentContractInput,
  type HrPositionInput,
  type LeaveDecisionInput,
  type LeaveListQuery,
  type LeaveRequestInput,
  type LeaveTypeInput,
  type PayrollItemInput,
  type PublicHolidayInput,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import { MAX_EXPORT_ROWS, sendXlsx, sendXlsxBuffer } from '../../core/export/xlsx';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { EmployeesService } from './employees.service';
import { HrPermissions as P } from './hr.permissions';
import { LeavesService } from './leaves.service';
import { PayrollService } from './payroll.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const periodPipe = new ZodValidationPipe(payrollPeriodSchema);
const archivable = { archived: z.boolean().optional() };
const yearPipe = new ZodValidationPipe(
  z.object({ year: z.coerce.number().int().min(2000).max(2100) }),
);
const previewPipe = new ZodValidationPipe(
  z.object({ startDate: isoDateSchema, endDate: isoDateSchema }),
);
const upload = () =>
  UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 12 * 1024 * 1024, files: 1, fields: 8 } }),
  );

/** Personnel : postes, fiches employés, contrats, absences, dossier RH (module 23a). */
@Controller('hr')
export class HrEmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @RequirePermission(P.manage)
  @Get('options')
  options() {
    return this.employees.options();
  }

  @RequirePermission(P.read)
  @Get('positions')
  positions() {
    return this.employees.positions();
  }

  @RequirePermission(P.manage)
  @Post('positions')
  createPosition(@Body(new ZodValidationPipe(hrPositionSchema)) body: HrPositionInput) {
    return this.employees.savePosition(null, body);
  }

  @RequirePermission(P.manage)
  @Put('positions/:id')
  updatePosition(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(hrPositionSchema.extend(archivable)))
    body: HrPositionInput & { archived?: boolean },
  ) {
    return this.employees.savePosition(id, body);
  }

  @RequirePermission(P.read)
  @Get('employees')
  list(@Query(new ZodValidationPipe(employeeListQuerySchema)) query: EmployeeListQuery) {
    return this.employees.list(query);
  }

  @RequirePermission(P.read)
  @Get('employees/export')
  async export(
    @Query(new ZodValidationPipe(employeeListQuerySchema)) query: EmployeeListQuery,
    @Res() res: Response,
  ): Promise<void> {
    const { data: items } = await this.employees.list({
      ...query,
      page: 1,
      pageSize: MAX_EXPORT_ROWS,
    });
    await sendXlsx(
      res,
      'personnel',
      'Personnel',
      [
        { header: 'Matricule', width: 14, value: (e) => e.employeeNumber },
        { header: 'Nom', width: 22, value: (e) => e.lastName },
        { header: 'Prénom', width: 22, value: (e) => e.firstName },
        { header: 'Poste', width: 26, value: (e) => e.positionTitle },
        { header: 'Département', width: 26, value: (e) => e.departmentName },
        {
          header: 'Contrat',
          width: 12,
          value: (e) => (e.contractType ? EMPLOYMENT_CONTRACT_TYPE_LABELS[e.contractType] : null),
        },
        { header: 'Embauche', width: 12, value: (e) => e.hireDate.split('-').reverse().join('/') },
        { header: 'Statut', width: 12, value: (e) => EMPLOYEE_STATUS_LABELS[e.status] },
        { header: 'E-mail', width: 28, value: (e) => e.email },
        { header: 'Téléphone', width: 16, value: (e) => e.phone },
      ],
      items,
    );
  }

  @RequirePermission(P.manage)
  @Post('employees')
  create(@Body(new ZodValidationPipe(employeeSchema)) body: EmployeeInput) {
    return this.employees.create(body);
  }

  @RequirePermission(P.read)
  @Get('employees/:id')
  get(@Param('id', idPipe) id: string) {
    return this.employees.get(id);
  }

  @RequirePermission(P.manage)
  @Put('employees/:id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(employeeSchema)) body: EmployeeInput,
  ) {
    return this.employees.update(id, body);
  }

  @RequirePermission(P.manage)
  @Post('employees/:id/status')
  @HttpCode(HttpStatus.OK)
  status(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(employeeStatusSchema)) body: EmployeeStatusInput,
  ) {
    return this.employees.changeStatus(id, body);
  }

  // ─── Contrats ───

  @RequirePermission(P.manage)
  @Post('employees/:id/contracts')
  createContract(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(employmentContractSchema)) body: EmploymentContractInput,
  ) {
    return this.employees.saveContract(id, null, body);
  }

  @RequirePermission(P.manage)
  @Put('employees/:id/contracts/:contractId')
  updateContract(
    @Param('id', idPipe) id: string,
    @Param('contractId', idPipe) contractId: string,
    @Body(new ZodValidationPipe(employmentContractSchema)) body: EmploymentContractInput,
  ) {
    return this.employees.saveContract(id, contractId, body);
  }

  @RequirePermission(P.manage)
  @Delete('employees/:id/contracts/:contractId')
  removeContract(@Param('id', idPipe) id: string, @Param('contractId', idPipe) contractId: string) {
    return this.employees.removeContract(id, contractId);
  }

  @RequirePermission(P.manage)
  @Post('employees/:id/contracts/:contractId/file')
  @upload()
  attachContract(
    @Param('id', idPipe) id: string,
    @Param('contractId', idPipe) contractId: string,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.employees.attachContractFile(id, contractId, file);
  }

  @RequirePermission(P.read)
  @Get('employees/:id/contracts/:contractId/file')
  async contractFile(
    @Param('id', idPipe) id: string,
    @Param('contractId', idPipe) contractId: string,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.employees.contractFile(id, contractId), 'no-store');
  }

  // ─── Absences ───

  @RequirePermission(P.manage)
  @Post('employees/:id/absences')
  @upload()
  addAbsence(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(employeeAbsenceSchema)) body: EmployeeAbsenceInput,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.employees.addAbsence(id, body, file);
  }

  @RequirePermission(P.manage)
  @Delete('employees/:id/absences/:absenceId')
  removeAbsence(@Param('id', idPipe) id: string, @Param('absenceId', idPipe) absenceId: string) {
    return this.employees.removeAbsence(id, absenceId);
  }

  @RequirePermission(P.read)
  @Get('employees/:id/absences/:absenceId/file')
  async absenceFile(
    @Param('id', idPipe) id: string,
    @Param('absenceId', idPipe) absenceId: string,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.employees.absenceFile(id, absenceId), 'no-store');
  }

  // ─── Dossier RH ───

  @RequirePermission(P.manage)
  @Post('employees/:id/documents')
  @upload()
  addDocument(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(employeeDocumentFieldsSchema))
    body: z.infer<typeof employeeDocumentFieldsSchema>,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.employees.addDocument(id, body, file);
  }

  @RequirePermission(P.manage)
  @Delete('employees/:id/documents/:documentId')
  removeDocument(@Param('id', idPipe) id: string, @Param('documentId', idPipe) documentId: string) {
    return this.employees.removeDocument(id, documentId);
  }

  @RequirePermission(P.read)
  @Get('employees/:id/documents/:documentId/file')
  async documentFile(
    @Param('id', idPipe) id: string,
    @Param('documentId', idPipe) documentId: string,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.employees.documentFile(id, documentId), 'no-store');
  }
}

/** Congés : types, jours fériés, demandes, décisions (module 23a). */
@Controller('hr')
export class HrLeavesController {
  constructor(private readonly leaves: LeavesService) {}

  @RequirePermission(P.request)
  @Get('leave-types')
  types() {
    return this.leaves.types();
  }

  @RequirePermission(P.manage)
  @Post('leave-types')
  createType(@Body(new ZodValidationPipe(leaveTypeSchema)) body: LeaveTypeInput) {
    return this.leaves.saveType(null, body);
  }

  @RequirePermission(P.manage)
  @Put('leave-types/:id')
  updateType(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(leaveTypeSchema.extend(archivable)))
    body: LeaveTypeInput & { archived?: boolean },
  ) {
    return this.leaves.saveType(id, body);
  }

  @RequirePermission(P.request)
  @Get('holidays')
  holidays(@Query(yearPipe) query: { year: number }) {
    return this.leaves.holidays(query.year);
  }

  @RequirePermission(P.manage)
  @Post('holidays')
  addHoliday(@Body(new ZodValidationPipe(publicHolidaySchema)) body: PublicHolidayInput) {
    return this.leaves.addHoliday(body);
  }

  @RequirePermission(P.manage)
  @Post('holidays/prefill')
  @HttpCode(HttpStatus.OK)
  prefill(@Body(yearPipe) body: { year: number }) {
    return this.leaves.prefillHolidays(body.year);
  }

  @RequirePermission(P.manage)
  @Delete('holidays/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeHoliday(@Param('id', idPipe) id: string): Promise<void> {
    await this.leaves.removeHoliday(id);
  }

  @RequirePermission(P.approve)
  @Get('leaves')
  list(@Query(new ZodValidationPipe(leaveListQuerySchema)) query: LeaveListQuery) {
    return this.leaves.list(query);
  }

  @RequirePermission(P.request)
  @Get('leaves/mine')
  mine() {
    return this.leaves.mine();
  }

  @RequirePermission(P.request)
  @Get('leaves/preview')
  preview(@Query(previewPipe) query: { startDate: string; endDate: string }) {
    return this.leaves.preview(query.startDate, query.endDate);
  }

  @RequirePermission(P.request)
  @Post('leaves')
  @upload()
  request(
    @Body(new ZodValidationPipe(leaveRequestSchema)) body: LeaveRequestInput,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.leaves.request(body, file);
  }

  @RequirePermission(P.approve)
  @Post('leaves/:id/decision')
  @HttpCode(HttpStatus.OK)
  decide(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(leaveDecisionSchema)) body: LeaveDecisionInput,
  ) {
    return this.leaves.decide(id, body);
  }

  @RequirePermission(P.request)
  @Post('leaves/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', idPipe) id: string) {
    return this.leaves.cancel(id);
  }

  @RequirePermission(P.request)
  @Get('leaves/:id/file')
  async file(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.leaves.file(id), 'no-store');
  }
}

/** Éléments de rémunération du mois (module 23a). */
@Controller('hr/payroll')
export class HrPayrollController {
  constructor(private readonly payroll: PayrollService) {}

  @RequirePermission(P.payroll)
  @Delete('items/:id')
  removeItem(@Param('id', idPipe) id: string) {
    return this.payroll.removeItem(id);
  }

  @RequirePermission(P.payroll)
  @Get(':period')
  get(@Param('period', periodPipe) period: string) {
    return this.payroll.get(period);
  }

  @RequirePermission(P.payroll)
  @Post(':period/prepare')
  @HttpCode(HttpStatus.OK)
  prepare(@Param('period', periodPipe) period: string) {
    return this.payroll.prepare(period);
  }

  @RequirePermission(P.payroll)
  @Post(':period/items')
  addItem(
    @Param('period', periodPipe) period: string,
    @Body(new ZodValidationPipe(payrollItemSchema)) body: PayrollItemInput,
  ) {
    return this.payroll.addItem(period, body);
  }

  @RequirePermission(P.payroll)
  @Post(':period/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('period', periodPipe) period: string) {
    return this.payroll.close(period);
  }

  @RequirePermission(P.export)
  @Get(':period/export')
  async export(@Param('period', periodPipe) period: string, @Res() res: Response): Promise<void> {
    sendXlsxBuffer(res, `remunerations-${period}`, await this.payroll.export(period));
  }
}
