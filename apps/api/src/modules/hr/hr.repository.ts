import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient | PrismaService['db'];

const EMPLOYEE_ROW = {
  position: { select: { title: true } },
  department: { select: { name: true } },
  contracts: {
    where: { deletedAt: null },
    select: { type: true, startDate: true, endDate: true },
  },
} satisfies Prisma.EmployeeInclude;

/** Ressources humaines (module 23a) : accès Prisma seulement ici. Filtre de l'établissement automatique (RLS). */
@Injectable()
export class HrRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  // ─── Postes ───

  positions() {
    return this.prisma.db.hrPosition.findMany({
      orderBy: [{ archivedAt: { sort: 'asc', nulls: 'first' } }, { title: 'asc' }],
      include: {
        department: { select: { name: true } },
        _count: { select: { employees: { where: { deletedAt: null, status: { not: 'left' } } } } },
      },
    });
  }

  findPosition(id: string) {
    return this.prisma.db.hrPosition.findFirst({ where: { id } });
  }

  createPosition(data: Prisma.HrPositionUncheckedCreateInput) {
    return this.prisma.db.hrPosition.create({ data });
  }

  updatePosition(id: string, data: Prisma.HrPositionUncheckedUpdateInput) {
    return this.prisma.db.hrPosition.update({ where: { id }, data });
  }

  findDepartment(id: string) {
    return this.prisma.db.department.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
  }

  // ─── Employés ───

  listEmployees(
    where: Prisma.EmployeeWhereInput,
    orderBy: Prisma.EmployeeOrderByWithRelationInput[],
    skip: number,
    take: number,
  ) {
    const filter = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.employee.findMany({
        where: filter,
        orderBy,
        skip,
        take,
        include: EMPLOYEE_ROW,
      }),
      this.prisma.db.employee.count({ where: filter }),
    ]);
  }

  findEmployee(id: string) {
    return this.prisma.db.employee.findFirst({
      where: { id, deletedAt: null },
      include: {
        ...EMPLOYEE_ROW,
        user: { select: { email: true } },
        teacher: { select: { firstName: true, lastName: true } },
      },
    });
  }

  employeeByUser(userId: string) {
    return this.prisma.db.employee.findFirst({
      where: { userId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, employeeNumber: true, status: true },
    });
  }

  employeesOnLeave(employeeIds: string[], day: Date) {
    return this.prisma.db.leaveRequest.findMany({
      where: {
        employeeId: { in: employeeIds },
        status: 'approved',
        startDate: { lte: day },
        endDate: { gte: day },
      },
      select: { employeeId: true },
    });
  }

  createEmployee(tx: TenantTransactionClient, data: Prisma.EmployeeUncheckedCreateInput) {
    return tx.employee.create({ data });
  }

  updateEmployee(id: string, data: Prisma.EmployeeUncheckedUpdateInput) {
    return this.prisma.db.employee.update({ where: { id }, data });
  }

  /** Membre actif de l'établissement (le compte relié doit en faire partie). */
  memberUser(userId: string) {
    return this.prisma.db.userInstitution.findFirst({
      where: { userId, status: 'active' },
      select: { userId: true },
    });
  }

  /** Choix du formulaire employé : départements, comptes membres, enseignants. */
  departments() {
    return this.prisma.db.department.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  }

  memberAccounts() {
    return this.prisma.db.userInstitution.findMany({
      where: { status: 'active' },
      orderBy: { user: { lastName: 'asc' } },
      select: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
      take: 2000,
    });
  }

  teachers() {
    return this.prisma.db.teacher.findMany({
      where: { deletedAt: null },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: { id: true, firstName: true, lastName: true },
      take: 2000,
    });
  }

  findTeacher(id: string) {
    return this.prisma.db.teacher.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
  }

  // ─── Contrats ───

  contracts(employeeId: string) {
    return this.prisma.db.employmentContract.findMany({
      where: { employeeId, deletedAt: null },
      orderBy: { startDate: 'desc' },
    });
  }

  findContract(employeeId: string, id: string) {
    return this.prisma.db.employmentContract.findFirst({
      where: { id, employeeId, deletedAt: null },
    });
  }

  createContract(data: Prisma.EmploymentContractUncheckedCreateInput) {
    return this.prisma.db.employmentContract.create({ data });
  }

  updateContract(id: string, data: Prisma.EmploymentContractUncheckedUpdateInput) {
    return this.prisma.db.employmentContract.update({ where: { id }, data });
  }

  /** Contrats en vigueur sur le mois avec un salaire, des employés non sortis avant le mois. */
  contractsForMonth(first: Date, last: Date) {
    return this.prisma.db.employmentContract.findMany({
      where: {
        deletedAt: null,
        grossSalary: { gt: 0 },
        startDate: { lte: last },
        OR: [{ endDate: null }, { endDate: { gte: first } }],
        employee: {
          deletedAt: null,
          OR: [{ leftOn: null }, { leftOn: { gte: first } }],
        },
      },
      select: { employeeId: true, grossSalary: true, type: true },
    });
  }

  // ─── Absences et dossier ───

  absences(employeeId: string) {
    return this.prisma.db.employeeAbsence.findMany({
      where: { employeeId, deletedAt: null },
      orderBy: { startDate: 'desc' },
      take: 100,
    });
  }

  findAbsence(employeeId: string, id: string) {
    return this.prisma.db.employeeAbsence.findFirst({ where: { id, employeeId, deletedAt: null } });
  }

  createAbsence(data: Prisma.EmployeeAbsenceUncheckedCreateInput) {
    return this.prisma.db.employeeAbsence.create({ data });
  }

  softDeleteAbsence(id: string) {
    return this.prisma.db.employeeAbsence.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  documents(employeeId: string) {
    return this.prisma.db.employeeDocument.findMany({
      where: { employeeId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  findDocument(employeeId: string, id: string) {
    return this.prisma.db.employeeDocument.findFirst({
      where: { id, employeeId, deletedAt: null },
    });
  }

  createDocument(data: Prisma.EmployeeDocumentUncheckedCreateInput) {
    return this.prisma.db.employeeDocument.create({ data });
  }

  softDeleteDocument(id: string) {
    return this.prisma.db.employeeDocument.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ─── Congés ───

  leaveTypes() {
    return this.prisma.db.leaveType.findMany({
      orderBy: [{ archivedAt: { sort: 'asc', nulls: 'first' } }, { name: 'asc' }],
    });
  }

  findLeaveType(id: string) {
    return this.prisma.db.leaveType.findFirst({ where: { id } });
  }

  createLeaveTypes(data: Prisma.LeaveTypeCreateManyInput[]) {
    return this.prisma.db.leaveType.createMany({ data, skipDuplicates: true });
  }

  createLeaveType(data: Prisma.LeaveTypeUncheckedCreateInput) {
    return this.prisma.db.leaveType.create({ data });
  }

  updateLeaveType(id: string, data: Prisma.LeaveTypeUncheckedUpdateInput) {
    return this.prisma.db.leaveType.update({ where: { id }, data });
  }

  holidays(from?: Date, to?: Date) {
    return this.prisma.db.publicHoliday.findMany({
      where: from && to ? { date: { gte: from, lte: to } } : {},
      orderBy: { date: 'asc' },
    });
  }

  createHolidays(data: Prisma.PublicHolidayCreateManyInput[]) {
    return this.prisma.db.publicHoliday.createMany({ data, skipDuplicates: true });
  }

  findHoliday(id: string) {
    return this.prisma.db.publicHoliday.findFirst({ where: { id } });
  }

  deleteHoliday(id: string) {
    return this.prisma.db.publicHoliday.delete({ where: { id } });
  }

  listLeaves(where: Prisma.LeaveRequestWhereInput, skip: number, take: number) {
    return Promise.all([
      this.prisma.db.leaveRequest.findMany({
        where,
        orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
        skip,
        take,
        include: {
          employee: {
            select: { firstName: true, lastName: true, employeeNumber: true, userId: true },
          },
          leaveType: { select: { name: true } },
        },
      }),
      this.prisma.db.leaveRequest.count({ where }),
    ]);
  }

  employeeLeaves(employeeId: string) {
    return this.prisma.db.leaveRequest.findMany({
      where: { employeeId },
      orderBy: { startDate: 'desc' },
      include: {
        employee: {
          select: { firstName: true, lastName: true, employeeNumber: true, userId: true },
        },
        leaveType: { select: { name: true } },
      },
    });
  }

  /** Demandes en cours ou accordées d'un employé qui touchent l'année (pour les soldes). */
  leavesForYear(employeeId: string, year: number, client: Client = this.prisma.db) {
    return client.leaveRequest.findMany({
      where: {
        employeeId,
        status: { in: ['pending', 'approved'] },
        startDate: { lte: new Date(`${year}-12-31T00:00:00Z`) },
        endDate: { gte: new Date(`${year}-01-01T00:00:00Z`) },
      },
      select: { leaveTypeId: true, startDate: true, endDate: true, status: true },
    });
  }

  /** Verrou de l'employé : deux demandes simultanées ne dépassent pas le solde. */
  async lockEmployee(tx: TenantTransactionClient, id: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM employees WHERE id = ${id}::uuid FOR UPDATE`;
  }

  findLeave(id: string, client: Client = this.prisma.db) {
    return client.leaveRequest.findFirst({
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
            email: true,
            phone: true,
            userId: true,
          },
        },
        leaveType: { select: { name: true } },
      },
    });
  }

  createLeave(tx: TenantTransactionClient, data: Prisma.LeaveRequestUncheckedCreateInput) {
    return tx.leaveRequest.create({ data });
  }

  updateLeave(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.LeaveRequestUncheckedUpdateInput,
  ) {
    return tx.leaveRequest.update({ where: { id }, data });
  }

  userNames(ids: string[]) {
    return this.prisma.db.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
  }

  // ─── Rémunérations ───

  findPeriod(period: string, client: Client = this.prisma.db) {
    return client.payrollPeriod.findFirst({ where: { period } });
  }

  async ensurePeriod(tx: TenantTransactionClient, institutionId: string, period: string) {
    await tx.$executeRaw`
      INSERT INTO payroll_periods (institution_id, period, updated_at)
      VALUES (${institutionId}::uuid, ${period}, CURRENT_TIMESTAMP)
      ON CONFLICT (institution_id, period) DO NOTHING`;
    const rows = await tx.$queryRaw<Array<{ id: string; closed_at: Date | null }>>`
      SELECT id, closed_at FROM payroll_periods WHERE institution_id = ${institutionId}::uuid AND period = ${period}
      FOR UPDATE`;
    return rows[0]!;
  }

  periodItems(periodId: string) {
    return this.prisma.db.payrollItem.findMany({
      where: { periodId, deletedAt: null },
      orderBy: [{ fromContract: 'desc' }, { kind: 'asc' }, { createdAt: 'asc' }],
      include: {
        employee: {
          select: {
            employeeNumber: true,
            firstName: true,
            lastName: true,
            position: { select: { title: true } },
          },
        },
      },
    });
  }

  contractItemEmployees(tx: TenantTransactionClient, periodId: string) {
    return tx.payrollItem.findMany({
      where: { periodId, fromContract: true, deletedAt: null },
      select: { employeeId: true },
    });
  }

  createItems(tx: TenantTransactionClient, data: Prisma.PayrollItemCreateManyInput[]) {
    return tx.payrollItem.createMany({ data });
  }

  createItem(tx: TenantTransactionClient, data: Prisma.PayrollItemUncheckedCreateInput) {
    return tx.payrollItem.create({ data });
  }

  findItem(id: string) {
    return this.prisma.db.payrollItem.findFirst({
      where: { id, deletedAt: null },
      include: { period: { select: { period: true, closedAt: true } } },
    });
  }

  softDeleteItem(tx: TenantTransactionClient, id: string) {
    return tx.payrollItem.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  closePeriod(tx: TenantTransactionClient, id: string, userId: string) {
    return tx.payrollPeriod.update({
      where: { id },
      data: { closedAt: new Date(), closedById: userId },
    });
  }
}
