import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  COURSE_TYPE_LABELS,
  calendarQuerySchema,
  cancelSessionSchema,
  completeSessionSchema,
  endSeriesSchema,
  moveSessionSchema,
  roomBookingListQuerySchema,
  roomBookingSchema,
  scheduleListQuerySchema,
  scheduleSchema,
  seriesSchema,
  sessionSchema,
  uuidSchema,
  type CalendarQuery,
  type CancelSessionInput,
  type CompleteSessionInput,
  type EndSeriesInput,
  type MoveSessionInput,
  type RoomBookingInput,
  type RoomBookingListQuery,
  type ScheduleInput,
  type ScheduleListQuery,
  type SeriesInput,
  type SessionInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { RequirePermission } from '../../core/auth/decorators';
import { sendPdf } from '../../core/export/pdf';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { DocumentsService } from '../documents/documents.service';
import { RoomBookingsService } from './room-bookings.service';
import { SchedulesPermissions as P } from './schedules.permissions';
import { SchedulesService } from './schedules.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const calendarPipe = new ZodValidationPipe(calendarQuerySchema);
const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  notes: z.string().trim().max(1000).nullish(),
});
const reasonSchema = z.object({ reason: z.string().trim().min(1, 'Indiquez un motif.').max(500) });
const frDate = (iso: string) => iso.split('-').reverse().join('/');
const WEEKDAYS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

@Controller('schedules')
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(scheduleListQuerySchema)) query: ScheduleListQuery) {
    return this.schedules.list(query);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(scheduleSchema)) body: ScheduleInput) {
    return this.schedules.create(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.schedules.get(id);
  }

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateSchema)) body: z.infer<typeof updateSchema>,
  ) {
    return this.schedules.update(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.schedules.archive(id);
  }

  @RequirePermission(P.manage)
  @Post(':id/series/check')
  @HttpCode(HttpStatus.OK)
  checkSeries(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(seriesSchema)) body: SeriesInput,
  ) {
    return this.schedules.checkSeries(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/series')
  addSeries(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(seriesSchema)) body: SeriesInput,
  ) {
    return this.schedules.addSeries(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/sessions/check')
  @HttpCode(HttpStatus.OK)
  checkSession(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(sessionSchema)) body: SessionInput,
  ) {
    return this.schedules.checkSession(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/sessions')
  addSession(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(sessionSchema)) body: SessionInput,
  ) {
    return this.schedules.addSession(id, body);
  }
}

@Controller('schedule-series')
export class ScheduleSeriesController {
  constructor(private readonly schedules: SchedulesService) {}

  @RequirePermission(P.manage)
  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  end(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(endSeriesSchema)) body: EndSeriesInput,
  ) {
    return this.schedules.endSeries(id, body);
  }
}

@Controller('schedule-sessions')
export class ScheduleSessionsController {
  constructor(
    private readonly schedules: SchedulesService,
    private readonly documents: DocumentsService,
  ) {}

  @RequirePermission(P.read)
  @Get()
  calendar(@Query(calendarPipe) query: CalendarQuery) {
    return this.schedules.calendar(query);
  }

  @RequirePermission(P.read)
  @Get('export.ics')
  async ical(@Query(calendarPipe) query: CalendarQuery, @Res() res: Response): Promise<void> {
    const body = await this.schedules.ical(query);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="emploi-du-temps.ics"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(body);
  }

  @RequirePermission(P.read)
  @Get('export.pdf')
  async pdf(@Query(calendarPipe) query: CalendarQuery, @Res() res: Response): Promise<void> {
    const sessions = await this.schedules.calendar(query);
    const first = sessions[0];
    const subject = query.teacherId
      ? first?.teacherName
      : query.roomId
        ? first?.roomName
        : first?.className;
    const doc = await this.documents.table({
      title: `Emploi du temps${subject ? ` — ${subject}` : ''}`,
      subtitle: `Du ${frDate(query.from)} au ${frDate(query.to)}`,
      columns: ['Jour', 'Horaire', 'Matière', 'Type', 'Classe', 'Enseignant', 'Salle', 'État'],
      rows: sessions.map((s) => [
        `${WEEKDAYS[new Date(`${s.date}T00:00:00Z`).getUTCDay() || 7]} ${frDate(s.date)}`,
        `${s.startTime}–${s.endTime}`,
        s.subjectName,
        COURSE_TYPE_LABELS[s.courseType],
        s.className,
        s.teacherName,
        s.roomName ?? '—',
        s.status === 'cancelled' ? 'Annulée' : s.status === 'done' ? 'Faite' : '',
      ]),
      fileName: 'emploi-du-temps.pdf',
    });
    sendPdf(res, doc);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.schedules.getSession(id);
  }

  @RequirePermission(P.manage)
  @Post(':id/check')
  @HttpCode(HttpStatus.OK)
  check(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(moveSessionSchema)) body: MoveSessionInput,
  ) {
    return this.schedules.checkMove(id, body);
  }

  @RequirePermission(P.manage)
  @Patch(':id')
  move(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(moveSessionSchema)) body: MoveSessionInput,
  ) {
    return this.schedules.move(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cancelSessionSchema)) body: CancelSessionInput,
  ) {
    return this.schedules.cancel(id, body);
  }

  @RequirePermission(P.complete)
  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(completeSessionSchema)) body: CompleteSessionInput,
  ) {
    return this.schedules.complete(id, body);
  }
}

@Controller('room-bookings')
export class RoomBookingsController {
  constructor(private readonly bookings: RoomBookingsService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(roomBookingListQuerySchema)) query: RoomBookingListQuery) {
    return this.bookings.list(query);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(roomBookingSchema)) body: RoomBookingInput) {
    return this.bookings.create(body);
  }

  @RequirePermission(P.manage)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(reasonSchema)) body: z.infer<typeof reasonSchema>,
  ) {
    return this.bookings.cancel(id, body.reason);
  }
}
