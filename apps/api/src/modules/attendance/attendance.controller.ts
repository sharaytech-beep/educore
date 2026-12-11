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
  ATTENDANCE_STATUS_LABELS,
  attendanceDayQuerySchema,
  attendanceSettingsSchema,
  attendanceStatsQuerySchema,
  correctRecordSchema,
  justificationListQuerySchema,
  justificationSchema,
  openQrSchema,
  qrScanSchema,
  reviewJustificationSchema,
  studentAttendanceQuerySchema,
  takeAttendanceSchema,
  thresholdSchema,
  uuidSchema,
  type AttendanceDayQuery,
  type AttendanceSettingsInput,
  type AttendanceStatsQuery,
  type CorrectRecordInput,
  type JustificationInput,
  type JustificationListQuery,
  type OpenQrInput,
  type QrScanInput,
  type ReviewJustificationInput,
  type StudentAttendanceQuery,
  type TakeAttendanceInput,
  type ThresholdInput,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import { sendXlsx } from '../../core/export/xlsx';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { AttendancePermissions as P } from './attendance.permissions';
import { AttendanceService } from './attendance.service';
import { JustificationsService } from './justifications.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const dayPipe = new ZodValidationPipe(attendanceDayQuerySchema);
const supervisorDayPipe = new ZodValidationPipe(
  attendanceDayQuerySchema.extend({ classId: uuidSchema.optional() }),
);

@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  // ─── Règles ───

  @RequirePermission(P.read)
  @Get('settings')
  settings() {
    return this.attendance.settings();
  }

  @RequirePermission(P.thresholds)
  @Put('settings')
  updateSettings(
    @Body(new ZodValidationPipe(attendanceSettingsSchema)) body: AttendanceSettingsInput,
  ) {
    return this.attendance.updateSettings(body);
  }

  @RequirePermission(P.read)
  @Get('thresholds')
  thresholds() {
    return this.attendance.thresholds();
  }

  @RequirePermission(P.thresholds)
  @Post('thresholds')
  createThreshold(@Body(new ZodValidationPipe(thresholdSchema)) body: ThresholdInput) {
    return this.attendance.createThreshold(body);
  }

  @RequirePermission(P.thresholds)
  @Patch('thresholds/:id')
  updateThreshold(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(thresholdSchema)) body: ThresholdInput,
  ) {
    return this.attendance.updateThreshold(id, body);
  }

  @RequirePermission(P.thresholds)
  @Delete('thresholds/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteThreshold(@Param('id', idPipe) id: string): Promise<void> {
    await this.attendance.deleteThreshold(id);
  }

  // ─── Cours du jour ───

  @RequirePermission(P.take)
  @Get('my-courses')
  myCourses(@Query(dayPipe) query: AttendanceDayQuery) {
    return this.attendance.myCourses(query.date);
  }

  @RequirePermission(P.correct)
  @Get('day')
  day(@Query(supervisorDayPipe) query: AttendanceDayQuery & { classId?: string }) {
    return this.attendance.supervisorDay(query.date, query.classId);
  }

  // ─── Feuille d'appel (par séance de l'emploi du temps) ───

  @RequirePermission(P.read)
  @Get('sessions/:scheduleSessionId')
  sheet(@Param('scheduleSessionId', idPipe) id: string) {
    return this.attendance.sheet(id);
  }

  @RequirePermission(P.take)
  @Put('sessions/:scheduleSessionId/records')
  take(
    @Param('scheduleSessionId', idPipe) id: string,
    @Body(new ZodValidationPipe(takeAttendanceSchema)) body: TakeAttendanceInput,
  ) {
    return this.attendance.take(id, body, 'teacher');
  }

  @RequirePermission(P.correct)
  @Put('sessions/:scheduleSessionId/supervision')
  supervise(
    @Param('scheduleSessionId', idPipe) id: string,
    @Body(new ZodValidationPipe(takeAttendanceSchema)) body: TakeAttendanceInput,
  ) {
    return this.attendance.take(id, body, 'supervisor');
  }

  @RequirePermission(P.take)
  @Post('sessions/:scheduleSessionId/qr')
  openQr(
    @Param('scheduleSessionId', idPipe) id: string,
    @Body(new ZodValidationPipe(openQrSchema)) body: OpenQrInput,
  ) {
    return this.attendance.openQr(id, body);
  }

  @RequirePermission(P.take)
  @Get('sessions/:scheduleSessionId/qr')
  currentQr(@Param('scheduleSessionId', idPipe) id: string) {
    return this.attendance.currentQr(id);
  }

  @RequirePermission(P.take)
  @Delete('sessions/:scheduleSessionId/qr')
  @HttpCode(HttpStatus.NO_CONTENT)
  async closeQr(@Param('scheduleSessionId', idPipe) id: string): Promise<void> {
    await this.attendance.closeQr(id);
  }

  /** Pointage par l'étudiant connecté (lecture « policy » : son propre dossier). */
  @RequirePermission(P.read)
  @Post('qr/scan')
  @HttpCode(HttpStatus.OK)
  scan(@Body(new ZodValidationPipe(qrScanSchema)) body: QrScanInput) {
    return this.attendance.scan(body.token);
  }

  // ─── Corrections ───

  @RequirePermission(P.correct)
  @Post('records/:id/correct')
  @HttpCode(HttpStatus.OK)
  correct(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(correctRecordSchema)) body: CorrectRecordInput,
  ) {
    return this.attendance.correct(id, body);
  }

  @RequirePermission(P.read)
  @Get('records/:id/corrections')
  corrections(@Param('id', idPipe) id: string) {
    return this.attendance.corrections(id);
  }

  // ─── Statistiques ───

  @RequirePermission(P.read)
  @Get('stats')
  stats(@Query(new ZodValidationPipe(attendanceStatsQuerySchema)) query: AttendanceStatsQuery) {
    return this.attendance.stats(query);
  }

  @RequirePermission(P.read)
  @Get('stats/export')
  async exportStats(
    @Query(new ZodValidationPipe(attendanceStatsQuerySchema)) query: AttendanceStatsQuery,
    @Res() res: Response,
  ): Promise<void> {
    const rows = await this.attendance.stats(query);
    const what =
      query.groupBy === 'class' ? 'Classe' : query.groupBy === 'subject' ? 'Matière' : 'Étudiant';
    await sendXlsx(
      res,
      'presences',
      'Présences',
      [
        { header: what, width: 36, value: (r) => r.label },
        { header: 'Lignes d’appel', width: 14, value: (r) => r.sessions },
        { header: ATTENDANCE_STATUS_LABELS.present, width: 12, value: (r) => r.present },
        { header: ATTENDANCE_STATUS_LABELS.absent, width: 12, value: (r) => r.absent },
        { header: ATTENDANCE_STATUS_LABELS.late, width: 12, value: (r) => r.late },
        { header: ATTENDANCE_STATUS_LABELS.excused, width: 12, value: (r) => r.excused },
        { header: 'Taux d’absence (%)', width: 18, value: (r) => r.absenceRate },
      ],
      rows,
    );
  }
}

/** Onglet « Absences » de la fiche étudiant (portée du module 07). */
@Controller('students')
export class StudentAttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @RequirePermission(P.read)
  @Get(':id/attendance')
  get(
    @Param('id', idPipe) id: string,
    @Query(new ZodValidationPipe(studentAttendanceQuerySchema)) query: StudentAttendanceQuery,
  ) {
    return this.attendance.studentAttendance(id, query);
  }
}

@Controller('absence-justifications')
export class JustificationsController {
  constructor(private readonly justifications: JustificationsService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(justificationListQuerySchema)) query: JustificationListQuery) {
    return this.justifications.list(query);
  }

  @RequirePermission(P.submit)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 6 } }),
  )
  submit(
    @Body(new ZodValidationPipe(justificationSchema)) body: JustificationInput,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.justifications.submit(body, file);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.justifications.get(id);
  }

  @RequirePermission(P.read)
  @Get(':id/file')
  async file(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.justifications.file(id), 'no-store');
  }

  @RequirePermission(P.review)
  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  review(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(reviewJustificationSchema)) body: ReviewJustificationInput,
  ) {
    return this.justifications.review(id, body);
  }
}
