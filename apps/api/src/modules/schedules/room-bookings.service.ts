import { Injectable } from '@nestjs/common';
import { toZoned } from '@educore/shared';
import type {
  PaginatedResult,
  RoomBookingDto,
  RoomBookingInput,
  RoomBookingListQuery,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  notFound,
  paginated,
  skipTake,
  violatedConstraint,
} from '../../core/common';
import { fromZoned } from '@educore/shared';
import { teacherName } from '../teachers/teachers.service';
import { SchedulesAudit as A } from './schedules.permissions';
import { SchedulesRepository } from './schedules.repository';

type BookingRow = NonNullable<Awaited<ReturnType<SchedulesRepository['findBooking']>>>;

function bookingDto(row: BookingRow, timeZone: string, names: Map<string, string>): RoomBookingDto {
  const start = toZoned(row.startsAt, timeZone);
  const end = toZoned(row.endsAt, timeZone);
  return {
    id: row.id,
    roomId: row.roomId,
    roomName: row.room.name,
    title: row.title,
    date: start.date,
    startTime: start.time,
    endTime: end.time,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    notes: row.notes,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    cancelReason: row.cancelReason,
    createdByName: row.createdById ? (names.get(row.createdById) ?? null) : null,
  };
}

/** Réservations de salles hors cours (examens, réunions, soutenances), sans chevauchement avec les séances. */
@Injectable()
export class RoomBookingsService {
  constructor(
    private readonly repository: SchedulesRepository,
    private readonly audit: AuditService,
  ) {}

  private timeZone() {
    return this.repository.institutionTimeZone(currentInstitutionId());
  }

  async list(query: RoomBookingListQuery): Promise<PaginatedResult<RoomBookingDto>> {
    const timeZone = await this.timeZone();
    const where: Prisma.RoomBookingWhereInput = {};
    if (query.roomId) where.roomId = query.roomId;
    if (!query.includeCancelled) where.cancelledAt = null;
    if (query.from) where.endsAt = { gte: fromZoned(query.from, '00:00', timeZone) };
    if (query.q) where.title = { contains: query.q, mode: 'insensitive' };
    const [rows, total] = await this.repository.listBookings(where, skipTake(query));
    const names = await this.repository.userNames(rows.map((r) => r.createdById));
    return paginated(
      rows.map((r) => bookingDto(r, timeZone, names)),
      total,
      query,
    );
  }

  async create(input: RoomBookingInput): Promise<RoomBookingDto> {
    const room = await this.repository.room(input.roomId);
    if (!room) throw notFound('Salle introuvable.');
    if (room.archivedAt) throw conflict('ROOM_ARCHIVED', 'Cette salle est archivée.');
    const timeZone = await this.timeZone();
    const startsAt = fromZoned(input.date, input.startTime, timeZone);
    const endsAt = fromZoned(input.date, input.endTime, timeZone);
    const row = await this.repository
      .tx(async (tx) => {
        await this.repository.lock(tx, [`room:${room.id}`]);
        const [sessions, bookings] = await Promise.all([
          this.repository.sessionsOfRoomOverlapping(tx, room.id, startsAt, endsAt),
          this.repository.bookingsOverlapping(tx, room.id, startsAt, endsAt),
        ]);
        const first = sessions[0];
        if (first) {
          throw conflict(
            'ROOM_BUSY',
            `La salle ${room.name} a un cours sur ce créneau (${first.assignment.subject.name}, ${first.academicClass.name}, ${teacherName(first.teacher)}).`,
          );
        }
        if (bookings[0]) {
          throw conflict(
            'ROOM_BUSY',
            `La salle ${room.name} est déjà réservée sur ce créneau (${bookings[0].title}).`,
          );
        }
        const created = await this.repository.createBooking(tx, {
          institutionId: currentInstitutionId(),
          roomId: room.id,
          title: input.title,
          startsAt,
          endsAt,
          notes: input.notes ?? null,
          createdById: currentUserId(),
        });
        await this.audit.log(
          { action: A.bookingCreated, entity: 'room_booking', entityId: created.id, after: input },
          tx,
        );
        return created;
      })
      .catch((e: unknown) => {
        if (violatedConstraint(e, ['room_bookings_overlap'])) {
          throw conflict('ROOM_BUSY', 'La salle est déjà réservée sur ce créneau.');
        }
        throw e;
      });
    return bookingDto(row, timeZone, await this.repository.userNames([row.createdById]));
  }

  async cancel(id: string, reason: string): Promise<RoomBookingDto> {
    const row = await this.repository.findBooking(id);
    if (!row) throw notFound('Réservation introuvable.');
    if (!(await this.repository.cancelBooking(id, reason))) {
      throw conflict('BOOKING_CANCELLED', 'Cette réservation est déjà annulée.');
    }
    await this.audit.log({
      action: A.bookingCancelled,
      entity: 'room_booking',
      entityId: id,
      after: { reason },
    });
    const after = await this.repository.findBooking(id);
    return bookingDto(
      after!,
      await this.timeZone(),
      await this.repository.userNames([after!.createdById]),
    );
  }
}
