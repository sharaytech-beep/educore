import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient | PrismaService['db'];

export const teacherInclude = {
  department: { select: { name: true } },
  user: { select: { email: true } },
  documents: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.TeacherInclude;
export type TeacherRow = Prisma.TeacherGetPayload<{ include: typeof teacherInclude }>;

export const assignmentInclude = {
  teacher: { select: { firstName: true, lastName: true, title: true } },
  subject: { select: { name: true, code: true } },
  academicClass: { select: { name: true } },
  academicYear: { select: { name: true, status: true } },
} satisfies Prisma.TeachingAssignmentInclude;
export type AssignmentRow = Prisma.TeachingAssignmentGetPayload<{
  include: typeof assignmentInclude;
}>;

export const hoursInclude = {
  teacher: { select: { firstName: true, lastName: true, title: true } },
  assignment: {
    select: {
      courseType: true,
      academicYearId: true,
      subject: { select: { name: true } },
      academicClass: { select: { name: true } },
    },
  },
  vacation: { select: { reference: true } },
} satisfies Prisma.TeachingHoursInclude;
export type HoursRow = Prisma.TeachingHoursGetPayload<{ include: typeof hoursInclude }>;

export const vacationInclude = {
  teacher: { select: { firstName: true, lastName: true, title: true } },
} satisfies Prisma.TeacherVacationInclude;
export type VacationRow = Prisma.TeacherVacationGetPayload<{ include: typeof vacationInclude }>;

/** Accès Prisma du module 09 (enseignants, contrats, disponibilités, affectations, heures, vacations). */
@Injectable()
export class TeachersRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  // ─── Droits de l'utilisateur courant ───

  grants(userId: string, permission: string) {
    return this.prisma.db.userRole.findMany({
      where: {
        userId,
        role: { deletedAt: null, permissions: { some: { permission: { code: permission } } } },
      },
      select: {
        role: {
          select: {
            permissions: {
              where: { permission: { code: permission } },
              select: { grant: true },
            },
          },
        },
      },
    });
  }

  isMember(userId: string) {
    return this.prisma.db.userInstitution
      .findFirst({ where: { userId, status: 'active' }, select: { id: true } })
      .then((row) => row !== null);
  }

  // ─── Profils ───

  findByUser(userId: string) {
    return this.prisma.db.teacher.findFirst({
      where: { userId, deletedAt: null },
      select: { id: true, archivedAt: true },
    });
  }

  findByEmployeeNumber(employeeNumber: string) {
    return this.prisma.db.teacher.findFirst({
      where: { employeeNumber, deletedAt: null },
      select: { id: true },
    });
  }

  findTeacher(id: string) {
    return this.prisma.db.teacher.findFirst({
      where: { id, deletedAt: null },
      include: teacherInclude,
    });
  }

  listTeachers(
    where: Prisma.TeacherWhereInput,
    orderBy: Prisma.TeacherOrderByWithRelationInput[],
    page: { skip: number; take: number },
  ) {
    const filter = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.teacher.findMany({ where: filter, orderBy, ...page, include: teacherInclude }),
      this.prisma.db.teacher.count({ where: filter }),
    ]);
  }

  createTeacher(data: Prisma.TeacherUncheckedCreateInput) {
    return this.prisma.db.teacher.create({ data, include: teacherInclude });
  }

  updateTeacher(id: string, data: Prisma.TeacherUncheckedUpdateInput) {
    return this.prisma.db.teacher.update({ where: { id }, data, include: teacherInclude });
  }

  departmentExists(id: string) {
    return this.prisma.db.department
      .findFirst({ where: { id, deletedAt: null }, select: { id: true } })
      .then((row) => row !== null);
  }

  createDocument(data: Prisma.TeacherDocumentUncheckedCreateInput) {
    return this.prisma.db.teacherDocument.create({ data });
  }

  findDocument(teacherId: string, id: string) {
    return this.prisma.db.teacherDocument.findFirst({ where: { id, teacherId, deletedAt: null } });
  }

  removeDocument(id: string) {
    return this.prisma.db.teacherDocument.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ─── Contrats ───

  listContracts(teacherId: string) {
    return this.prisma.db.teacherContract.findMany({
      where: { teacherId, deletedAt: null },
      orderBy: { startDate: 'desc' },
    });
  }

  findContract(teacherId: string, id: string) {
    return this.prisma.db.teacherContract.findFirst({ where: { id, teacherId, deletedAt: null } });
  }

  createContract(data: Prisma.TeacherContractUncheckedCreateInput) {
    return this.prisma.db.teacherContract.create({ data });
  }

  updateContract(id: string, data: Prisma.TeacherContractUncheckedUpdateInput) {
    return this.prisma.db.teacherContract.update({ where: { id }, data });
  }

  /** Heures validées couvertes par la période d'un contrat (un contrat ainsi utilisé n'est plus supprimable). */
  countValidatedHoursBetween(teacherId: string, start: Date, end: Date | null) {
    return this.prisma.db.teachingHours.count({
      where: {
        teacherId,
        status: 'validated',
        sessionDate: { gte: start, ...(end ? { lte: end } : {}) },
      },
    });
  }

  // ─── Disponibilités ───

  listSlots(teacherId: string) {
    return this.prisma.db.teacherAvailability.findMany({
      where: { teacherId },
      orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
    });
  }

  replaceSlots(
    teacherId: string,
    rows: Omit<Prisma.TeacherAvailabilityUncheckedCreateInput, 'teacherId'>[],
  ) {
    return this.tx(async (tx) => {
      await tx.teacherAvailability.deleteMany({ where: { teacherId } });
      if (rows.length) {
        await tx.teacherAvailability.createMany({ data: rows.map((r) => ({ ...r, teacherId })) });
      }
    });
  }

  listUnavailabilities(teacherId: string, from: Date) {
    return this.prisma.db.teacherUnavailability.findMany({
      where: { teacherId, deletedAt: null, endsAt: { gte: from } },
      orderBy: { startsAt: 'asc' },
    });
  }

  createUnavailability(data: Prisma.TeacherUnavailabilityUncheckedCreateInput) {
    return this.prisma.db.teacherUnavailability.create({ data });
  }

  findUnavailability(teacherId: string, id: string) {
    return this.prisma.db.teacherUnavailability.findFirst({
      where: { id, teacherId, deletedAt: null },
    });
  }

  removeUnavailability(id: string) {
    return this.prisma.db.teacherUnavailability.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ─── Affectations ───

  listAssignments(
    where: Prisma.TeachingAssignmentWhereInput,
    orderBy: Prisma.TeachingAssignmentOrderByWithRelationInput[],
    page?: { skip: number; take: number },
  ) {
    return Promise.all([
      this.prisma.db.teachingAssignment.findMany({
        where,
        orderBy,
        ...(page ?? {}),
        include: assignmentInclude,
      }),
      this.prisma.db.teachingAssignment.count({ where }),
    ]);
  }

  findAssignment(id: string) {
    return this.prisma.db.teachingAssignment.findFirst({
      where: { id },
      include: assignmentInclude,
    });
  }

  findActiveAssignment(where: Prisma.TeachingAssignmentWhereInput) {
    return this.prisma.db.teachingAssignment.findFirst({
      where: { ...where, endedAt: null },
      select: { id: true },
    });
  }

  // ─── Responsables d'UE (D-52) ───

  unitResponsibles(classId: string) {
    return this.prisma.db.unitResponsible.findMany({ where: { classId } });
  }

  findUnitResponsible(classId: string, teachingUnitId: string) {
    return this.prisma.db.unitResponsible.findFirst({ where: { classId, teachingUnitId } });
  }

  /** UE dont l'enseignant est responsable (classe, UE). */
  unitsOf(teacherId: string) {
    return this.prisma.db.unitResponsible.findMany({
      where: { teacherId },
      select: { classId: true, teachingUnitId: true },
    });
  }

  classAssignmentsWithTeacher(classId: string) {
    return this.prisma.db.teachingAssignment.findMany({
      where: { classId, endedAt: null },
      select: { teacherId: true, subjectId: true },
    });
  }

  teacherNames(ids: string[]) {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return Promise.resolve(new Map<string, string>());
    return this.prisma.db.teacher
      .findMany({
        where: { id: { in: unique } },
        select: { id: true, title: true, firstName: true, lastName: true },
      })
      .then(
        (rows) =>
          new Map(
            rows.map((t) => [t.id, [t.title, t.firstName, t.lastName].filter(Boolean).join(' ')]),
          ),
      );
  }

  findTeacherBasic(id: string) {
    return this.prisma.db.teacher.findFirst({
      where: { id },
      select: { id: true, archivedAt: true },
    });
  }

  assignedClassIds(teacherId: string) {
    return this.prisma.db.teachingAssignment
      .findMany({
        where: { teacherId, endedAt: null },
        select: { classId: true },
        distinct: ['classId'],
      })
      .then((rows) => rows.map((r) => r.classId));
  }

  createAssignment(client: Client, data: Prisma.TeachingAssignmentUncheckedCreateInput) {
    return client.teachingAssignment.create({ data, include: assignmentInclude });
  }

  updateAssignment(
    client: Client,
    id: string,
    data: Prisma.TeachingAssignmentUncheckedUpdateInput,
  ) {
    return client.teachingAssignment.update({ where: { id }, data, include: assignmentInclude });
  }

  /** Minutes par affectation et par statut (heures non rejetées). */
  minutesByAssignment(assignmentIds: string[]) {
    if (assignmentIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.teachingHours.groupBy({
      by: ['assignmentId', 'status'],
      where: { assignmentId: { in: assignmentIds }, status: { not: 'rejected' } },
      _sum: { minutes: true },
    });
  }

  // ─── Heures ───

  createHours(data: Prisma.TeachingHoursUncheckedCreateInput) {
    return this.prisma.db.teachingHours.create({ data, include: hoursInclude });
  }

  listHours(
    where: Prisma.TeachingHoursWhereInput,
    orderBy: Prisma.TeachingHoursOrderByWithRelationInput[],
    page: { skip: number; take: number },
  ) {
    return Promise.all([
      this.prisma.db.teachingHours.findMany({ where, orderBy, ...page, include: hoursInclude }),
      this.prisma.db.teachingHours.count({ where }),
    ]);
  }

  findHours(ids: string[]) {
    return this.prisma.db.teachingHours.findMany({
      where: { id: { in: ids } },
      include: hoursInclude,
    });
  }

  /** Décision sur des heures encore en attente (conditionnelle : pas de double traitement). */
  reviewHours(ids: string[], data: Prisma.TeachingHoursUncheckedUpdateManyInput) {
    return this.prisma.db.teachingHours.updateMany({
      where: { id: { in: ids }, status: 'pending' },
      data,
    });
  }

  /** Heures validées d'un enseignant jusqu'à une date, pour les années académiques données (calcul des vacations). */
  validatedHoursUntil(teacherId: string, yearIds: string[], until: Date) {
    return this.prisma.db.teachingHours.findMany({
      where: {
        teacherId,
        status: 'validated',
        sessionDate: { lte: until },
        assignment: { academicYearId: { in: yearIds } },
      },
      orderBy: [{ sessionDate: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        sessionDate: true,
        minutes: true,
        vacationId: true,
        assignment: { select: { academicYearId: true } },
      },
    });
  }

  yearsWithHoursBetween(teacherId: string, from: Date, to: Date) {
    return this.prisma.db.teachingAssignment
      .findMany({
        where: {
          teacherId,
          hours: { some: { status: 'validated', sessionDate: { gte: from, lte: to } } },
        },
        select: { academicYearId: true },
        distinct: ['academicYearId'],
      })
      .then((rows) => rows.map((r) => r.academicYearId));
  }

  // ─── Vacations ───

  createVacation(client: Client, data: Prisma.TeacherVacationUncheckedCreateInput) {
    return client.teacherVacation.create({ data, include: vacationInclude });
  }

  /** Rattache des heures à un état ; renvoie le nombre d'heures effectivement rattachées (non encore payées). */
  attachHours(client: Client, vacationId: string, ids: string[]) {
    return client.teachingHours.updateMany({
      where: { id: { in: ids }, status: 'validated', vacationId: null },
      data: { vacationId },
    });
  }

  detachHours(client: Client, vacationId: string) {
    return client.teachingHours.updateMany({ where: { vacationId }, data: { vacationId: null } });
  }

  findVacation(id: string) {
    return this.prisma.db.teacherVacation.findFirst({ where: { id }, include: vacationInclude });
  }

  listVacations(
    where: Prisma.TeacherVacationWhereInput,
    orderBy: Prisma.TeacherVacationOrderByWithRelationInput[],
    page: { skip: number; take: number },
  ) {
    return Promise.all([
      this.prisma.db.teacherVacation.findMany({
        where,
        orderBy,
        ...page,
        include: vacationInclude,
      }),
      this.prisma.db.teacherVacation.count({ where }),
    ]);
  }

  /** Changement d'état conditionnel : n'aboutit que si l'état est encore « validé ». */
  async closeVacation(
    client: Client,
    id: string,
    data: Prisma.TeacherVacationUncheckedUpdateManyInput,
  ) {
    const { count } = await client.teacherVacation.updateMany({
      where: { id, status: 'validated' },
      data,
    });
    return count === 1;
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
