import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient | PrismaService['db'];

export const justificationInclude = {
  student: { select: { firstName: true, lastName: true, matricule: true } },
  _count: { select: { records: true } },
} satisfies Prisma.AbsenceJustificationInclude;
export type JustificationRow = Prisma.AbsenceJustificationGetPayload<{
  include: typeof justificationInclude;
}>;

/** Accès Prisma du module 11. */
@Injectable()
export class AttendanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 30_000 });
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

  // ─── Règles ───

  settings() {
    return this.prisma.db.attendanceSettings.findFirst();
  }

  createSettings(data: Prisma.AttendanceSettingsUncheckedCreateInput) {
    return this.prisma.db.attendanceSettings.create({ data });
  }

  updateSettings(id: string, data: Prisma.AttendanceSettingsUncheckedUpdateInput) {
    return this.prisma.db.attendanceSettings.update({ where: { id }, data });
  }

  thresholds() {
    return this.prisma.db.attendanceThreshold.findMany({
      include: { program: { select: { name: true } } },
      orderBy: [{ programId: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
    });
  }

  findThreshold(id: string) {
    return this.prisma.db.attendanceThreshold.findFirst({
      where: { id },
      include: { program: { select: { name: true } } },
    });
  }

  /** Règle de la formation, à défaut la règle par défaut de l'établissement. */
  async thresholdFor(programId: string | null, client: Client = this.prisma.db) {
    const rows = await client.attendanceThreshold.findMany({
      where: { OR: [{ programId: null }, ...(programId ? [{ programId }] : [])] },
    });
    return (
      rows.find((r) => r.programId === programId && programId) ??
      rows.find((r) => !r.programId) ??
      null
    );
  }

  createThreshold(data: Prisma.AttendanceThresholdUncheckedCreateInput) {
    return this.prisma.db.attendanceThreshold.create({
      data,
      include: { program: { select: { name: true } } },
    });
  }

  updateThreshold(id: string, data: Prisma.AttendanceThresholdUncheckedUpdateInput) {
    return this.prisma.db.attendanceThreshold.update({
      where: { id },
      data,
      include: { program: { select: { name: true } } },
    });
  }

  deleteThreshold(id: string) {
    return this.prisma.db.attendanceThreshold.delete({ where: { id } });
  }

  // ─── Appels ───

  findSessionBySchedule(scheduleSessionId: string, client: Client = this.prisma.db) {
    return client.attendanceSession.findFirst({ where: { scheduleSessionId } });
  }

  findSession(id: string) {
    return this.prisma.db.attendanceSession.findFirst({ where: { id } });
  }

  createSession(data: Prisma.AttendanceSessionUncheckedCreateInput) {
    return this.prisma.db.attendanceSession.create({ data });
  }

  updateSession(
    id: string,
    data: Prisma.AttendanceSessionUncheckedUpdateInput,
    client: Client = this.prisma.db,
  ) {
    return client.attendanceSession.update({ where: { id }, data });
  }

  sessionsWithRecords(scheduleSessionIds: string[]) {
    return this.prisma.db.attendanceSession.findMany({
      where: { scheduleSessionId: { in: scheduleSessionIds } },
      include: { records: { select: { status: true } } },
    });
  }

  records(attendanceSessionId: string, client: Client = this.prisma.db) {
    return client.attendanceRecord.findMany({
      where: { attendanceSessionId },
      include: { _count: { select: { corrections: true } } },
    });
  }

  findRecord(id: string) {
    return this.prisma.db.attendanceRecord.findFirst({
      where: { id },
      include: { attendanceSession: true },
    });
  }

  createRecords(tx: TenantTransactionClient, data: Prisma.AttendanceRecordCreateManyInput[]) {
    return tx.attendanceRecord.createMany({ data });
  }

  updateRecord(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.AttendanceRecordUncheckedUpdateInput,
  ) {
    return tx.attendanceRecord.update({ where: { id }, data });
  }

  createCorrection(
    tx: TenantTransactionClient,
    data: Prisma.AttendanceCorrectionUncheckedCreateInput,
  ) {
    return tx.attendanceCorrection.create({ data });
  }

  corrections(recordId: string) {
    return this.prisma.db.attendanceCorrection.findMany({
      where: { recordId },
      orderBy: { createdAt: 'desc' },
    });
  }

  createQrScan(tx: TenantTransactionClient, data: Prisma.AttendanceQrScanUncheckedCreateInput) {
    return tx.attendanceQrScan.create({ data });
  }

  // ─── Dossier étudiant, totaux, statistiques ───

  studentRecords(
    studentId: string,
    academicYearId: string | undefined,
    client: Client = this.prisma.db,
  ) {
    return client.attendanceRecord.findMany({
      where: {
        studentId,
        ...(academicYearId ? { attendanceSession: { academicYearId } } : {}),
      },
      include: {
        attendanceSession: { select: { startsAt: true, endsAt: true, subjectId: true } },
        _count: { select: { corrections: true } },
      },
      orderBy: { attendanceSession: { startsAt: 'desc' } },
    });
  }

  statusesOf(studentId: string, academicYearId: string, client: Client) {
    return client.attendanceRecord.findMany({
      where: { studentId, attendanceSession: { academicYearId } },
      select: { status: true },
    });
  }

  alerts(studentId: string, academicYearId: string | undefined) {
    return this.prisma.db.attendanceAlert.findMany({
      where: { studentId, ...(academicYearId ? { academicYearId } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  existingAlerts(studentId: string, academicYearId: string, client: Client) {
    return client.attendanceAlert.findMany({ where: { studentId, academicYearId } });
  }

  createAlerts(tx: TenantTransactionClient, data: Prisma.AttendanceAlertCreateManyInput[]) {
    return tx.attendanceAlert.createMany({ data, skipDuplicates: true });
  }

  statsRows(where: Prisma.AttendanceSessionWhereInput) {
    return this.prisma.db.attendanceSession.findMany({
      where,
      select: {
        classId: true,
        subjectId: true,
        records: {
          select: {
            status: true,
            studentId: true,
            student: { select: { firstName: true, lastName: true, matricule: true } },
          },
        },
      },
    });
  }

  // ─── Justificatifs ───

  listJustifications(
    where: Prisma.AbsenceJustificationWhereInput,
    page: { skip: number; take: number },
  ) {
    return Promise.all([
      this.prisma.db.absenceJustification.findMany({
        where,
        include: justificationInclude,
        orderBy: [{ createdAt: 'desc' }],
        ...page,
      }),
      this.prisma.db.absenceJustification.count({ where }),
    ]);
  }

  findJustification(id: string) {
    return this.prisma.db.absenceJustification.findFirst({
      where: { id },
      include: justificationInclude,
    });
  }

  createJustification(
    tx: TenantTransactionClient,
    data: Prisma.AbsenceJustificationUncheckedCreateInput,
  ) {
    return tx.absenceJustification.create({ data, include: justificationInclude });
  }

  /** Passe un justificatif en attente à son état final (0 ligne : déjà traité par quelqu'un d'autre). */
  reviewJustification(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.AbsenceJustificationUncheckedUpdateInput,
  ) {
    return tx.absenceJustification.updateMany({ where: { id, status: 'pending' }, data });
  }

  /** Absences et retards non encore excusés d'un étudiant entre deux instants. */
  recordsToExcuse(tx: TenantTransactionClient, studentId: string, from: Date, to: Date) {
    return tx.attendanceRecord.findMany({
      where: {
        studentId,
        status: { in: ['absent', 'late'] },
        justificationId: null,
        attendanceSession: { startsAt: { gte: from, lt: to } },
      },
      include: { attendanceSession: { select: { academicYearId: true } } },
    });
  }

  /** Justificatifs acceptés couvrant une date (appel saisi après l'acceptation). */
  approvedCovering(tx: TenantTransactionClient, studentIds: string[], day: Date) {
    if (studentIds.length === 0) return Promise.resolve([]);
    return tx.absenceJustification.findMany({
      where: {
        studentId: { in: studentIds },
        status: 'approved',
        fromDate: { lte: day },
        toDate: { gte: day },
      },
      select: { id: true, studentId: true },
    });
  }
}
