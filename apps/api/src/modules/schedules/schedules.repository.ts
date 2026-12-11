import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient | PrismaService['db'];

export const scheduleInclude = {
  academicClass: { select: { name: true, programId: true } },
  academicYear: { select: { name: true, status: true } },
  academicPeriod: { select: { name: true } },
  _count: { select: { sessions: { where: { status: { not: 'cancelled' } } } } },
} satisfies Prisma.ScheduleInclude;
export type ScheduleRow = Prisma.ScheduleGetPayload<{ include: typeof scheduleInclude }>;

export const sessionInclude = {
  assignment: {
    select: {
      courseType: true,
      subjectId: true,
      subject: { select: { name: true, code: true } },
    },
  },
  teacher: { select: { title: true, firstName: true, lastName: true } },
  academicClass: { select: { name: true } },
  room: { select: { name: true } },
} satisfies Prisma.ScheduleSessionInclude;
export type SessionRow = Prisma.ScheduleSessionGetPayload<{ include: typeof sessionInclude }>;

/** Accès Prisma du module 10. */
@Injectable()
export class SchedulesRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  /**
   * Verrou transactionnel par ressource (salle, enseignant, classe) : deux enregistrements concurrents sur la même
   * ressource sont sérialisés, le second voit le premier lors de son contrôle de conflits.
   */
  async lock(tx: TenantTransactionClient, keys: string[]): Promise<void> {
    for (const key of [...new Set(keys)].sort()) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    }
  }

  // ─── Emplois du temps ───

  listSchedules(
    where: Prisma.ScheduleWhereInput,
    orderBy: Prisma.ScheduleOrderByWithRelationInput[],
    page: { skip: number; take: number },
  ) {
    return Promise.all([
      this.prisma.db.schedule.findMany({ where, orderBy, ...page, include: scheduleInclude }),
      this.prisma.db.schedule.count({ where }),
    ]);
  }

  findSchedule(id: string) {
    return this.prisma.db.schedule.findFirst({ where: { id }, include: scheduleInclude });
  }

  findActiveSchedule(classId: string, academicPeriodId: string | null) {
    return this.prisma.db.schedule.findFirst({
      where: { classId, academicPeriodId, archivedAt: null },
      select: { id: true },
    });
  }

  createSchedule(data: Prisma.ScheduleUncheckedCreateInput) {
    return this.prisma.db.schedule.create({ data, include: scheduleInclude });
  }

  updateSchedule(id: string, data: Prisma.ScheduleUncheckedUpdateInput) {
    return this.prisma.db.schedule.update({ where: { id }, data, include: scheduleInclude });
  }

  period(id: string) {
    return this.prisma.db.academicPeriod.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true, academicYearId: true, startDate: true, endDate: true },
    });
  }

  year(id: string) {
    return this.prisma.db.academicYear.findFirst({
      where: { id },
      select: { id: true, name: true, startDate: true, endDate: true, status: true },
    });
  }

  room(id: string) {
    return this.prisma.db.room.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true, capacity: true, archivedAt: true },
    });
  }

  // ─── Séances ───

  /** Séances actives qui chevauchent [from, to[ pour l'une des ressources données. */
  overlapping(
    client: Client | undefined,
    from: Date,
    to: Date,
    resources: { teacherId: string; classId: string; roomId: string | null },
  ) {
    return (client ?? this.prisma.db).scheduleSession.findMany({
      where: {
        status: { not: 'cancelled' },
        startsAt: { lt: to },
        endsAt: { gt: from },
        OR: [
          { teacherId: resources.teacherId },
          { classId: resources.classId },
          ...(resources.roomId ? [{ roomId: resources.roomId }] : []),
        ],
      },
      include: sessionInclude,
    });
  }

  bookingsOverlapping(client: Client | undefined, roomId: string, from: Date, to: Date) {
    return (client ?? this.prisma.db).roomBooking.findMany({
      where: { roomId, cancelledAt: null, startsAt: { lt: to }, endsAt: { gt: from } },
    });
  }

  sessionsOfRoomOverlapping(client: Client | undefined, roomId: string, from: Date, to: Date) {
    return (client ?? this.prisma.db).scheduleSession.findMany({
      where: { roomId, status: { not: 'cancelled' }, startsAt: { lt: to }, endsAt: { gt: from } },
      include: sessionInclude,
    });
  }

  /** Minutes déjà programmées (séances non annulées) d'une affectation. */
  async scheduledMinutes(assignmentId: string, excludeIds: string[] = []): Promise<number> {
    const rows = await this.prisma.db.scheduleSession.findMany({
      where: {
        assignmentId,
        status: { not: 'cancelled' },
        ...(excludeIds.length ? { id: { notIn: excludeIds } } : {}),
      },
      select: { startsAt: true, endsAt: true },
    });
    return rows.reduce((s, r) => s + (r.endsAt.getTime() - r.startsAt.getTime()) / 60_000, 0);
  }

  createSeries(client: Client, data: Prisma.ScheduleSeriesUncheckedCreateInput) {
    return client.scheduleSeries.create({ data });
  }

  findSeries(id: string) {
    return this.prisma.db.scheduleSeries.findFirst({ where: { id } });
  }

  endSeries(client: Client, id: string) {
    return client.scheduleSeries.update({ where: { id }, data: { endedAt: new Date() } });
  }

  createSessions(client: Client, data: Prisma.ScheduleSessionUncheckedCreateInput[]) {
    return client.scheduleSession.createManyAndReturn({ data, include: sessionInclude });
  }

  findSession(id: string) {
    return this.prisma.db.scheduleSession.findFirst({ where: { id }, include: sessionInclude });
  }

  updateSession(client: Client, id: string, data: Prisma.ScheduleSessionUncheckedUpdateInput) {
    return client.scheduleSession.update({ where: { id }, data, include: sessionInclude });
  }

  /** Annule les séances prévues d'une série à partir d'un instant ; renvoie les séances annulées. */
  async cancelSeriesFrom(
    client: Client,
    seriesId: string,
    from: Date,
    reason: string,
    userId: string | null,
  ) {
    const rows = await client.scheduleSession.findMany({
      where: { seriesId, status: 'planned', startsAt: { gte: from } },
      select: { id: true },
    });
    await client.scheduleSession.updateMany({
      where: { id: { in: rows.map((r) => r.id) }, status: 'planned' },
      data: { status: 'cancelled', cancelReason: reason, updatedById: userId },
    });
    return rows.map((r) => r.id);
  }

  listSessions(where: Prisma.ScheduleSessionWhereInput) {
    return this.prisma.db.scheduleSession.findMany({
      where,
      orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }],
      take: 2_000,
      include: sessionInclude,
    });
  }

  // ─── Réservations ───

  createBooking(client: Client, data: Prisma.RoomBookingUncheckedCreateInput) {
    return client.roomBooking.create({ data, include: { room: { select: { name: true } } } });
  }

  findBooking(id: string) {
    return this.prisma.db.roomBooking.findFirst({
      where: { id },
      include: { room: { select: { name: true } } },
    });
  }

  listBookings(where: Prisma.RoomBookingWhereInput, page: { skip: number; take: number }) {
    return Promise.all([
      this.prisma.db.roomBooking.findMany({
        where,
        orderBy: { startsAt: 'asc' },
        ...page,
        include: { room: { select: { name: true } } },
      }),
      this.prisma.db.roomBooking.count({ where }),
    ]);
  }

  async cancelBooking(id: string, reason: string) {
    const { count } = await this.prisma.db.roomBooking.updateMany({
      where: { id, cancelledAt: null },
      data: { cancelledAt: new Date(), cancelReason: reason },
    });
    return count === 1;
  }

  institutionTimeZone(institutionId: string) {
    return this.prisma.db.institution
      .findFirst({ where: { id: institutionId }, select: { timezone: true } })
      .then((row) => row?.timezone ?? 'Africa/Dakar');
  }

  userNames(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return Promise.resolve(new Map<string, string>());
    return this.prisma.db.user
      .findMany({
        where: { id: { in: unique } },
        select: { id: true, firstName: true, lastName: true },
      })
      .then((rows) => new Map(rows.map((u) => [u.id, `${u.firstName} ${u.lastName}`])));
  }
}
