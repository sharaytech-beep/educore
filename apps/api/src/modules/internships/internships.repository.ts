import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/** Stage avec ce qu'il faut pour l'afficher (étudiant, classe en cours, partenaire, service, encadreur, tuteur). */
export const internshipInclude = {
  student: {
    select: {
      id: true,
      matricule: true,
      firstName: true,
      lastName: true,
      enrollments: {
        where: { status: 'active' },
        select: {
          academicClass: {
            select: { name: true, programId: true, level: { select: { rank: true } } },
          },
        },
        take: 1,
      },
    },
  },
  organization: { select: { id: true, name: true, kind: true } },
  careUnit: { select: { id: true, name: true } },
  supervisor: { select: { id: true, firstName: true, lastName: true, userId: true } },
  tutor: { select: { id: true, firstName: true, lastName: true, title: true } },
} satisfies Prisma.InternshipInclude;
export type InternshipRow = Prisma.InternshipGetPayload<{ include: typeof internshipInclude }>;

/** Accès Prisma du module 21 (stages) ; établissement courant (extension + RLS). */
@Injectable()
export class InternshipsRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  // ─── Partenaires ───
  partners(where: Prisma.PartnerOrganizationWhereInput, page: { skip: number; take: number }) {
    const filter = { AND: [where, { deletedAt: null }] };
    return Promise.all([
      this.prisma.db.partnerOrganization.findMany({
        where: filter,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        include: {
          _count: {
            select: {
              supervisors: { where: { deletedAt: null } },
              careUnits: { where: { deletedAt: null } },
              internships: { where: { deletedAt: null } },
            },
          },
        },
        ...page,
      }),
      this.prisma.db.partnerOrganization.count({ where: filter }),
    ]);
  }
  partner(id: string) {
    return this.prisma.db.partnerOrganization.findFirst({
      where: { id, deletedAt: null },
      include: {
        _count: {
          select: {
            supervisors: { where: { deletedAt: null } },
            careUnits: { where: { deletedAt: null } },
            internships: { where: { deletedAt: null } },
          },
        },
      },
    });
  }
  createPartner(data: Prisma.PartnerOrganizationUncheckedCreateInput) {
    return this.prisma.db.partnerOrganization.create({ data });
  }
  updatePartner(id: string, data: Prisma.PartnerOrganizationUncheckedUpdateInput) {
    return this.prisma.db.partnerOrganization.update({ where: { id }, data });
  }
  activeInternshipsAt(organizationId: string) {
    return this.prisma.db.internship.count({
      where: { organizationId, deletedAt: null, status: { in: ['planned', 'ongoing'] } },
    });
  }

  // ─── Encadreurs ───
  supervisors(where: Prisma.InternshipSupervisorWhereInput) {
    return this.prisma.db.internshipSupervisor.findMany({
      where: { AND: [where, { deletedAt: null }] },
      include: { organization: { select: { name: true } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
  }
  supervisor(id: string) {
    return this.prisma.db.internshipSupervisor.findFirst({
      where: { id, deletedAt: null },
      include: { organization: { select: { name: true } } },
    });
  }
  supervisorIdsOfUser(userId: string) {
    return this.prisma.db.internshipSupervisor
      .findMany({ where: { userId, deletedAt: null }, select: { id: true } })
      .then((rows) => rows.map((r) => r.id));
  }
  createSupervisor(data: Prisma.InternshipSupervisorUncheckedCreateInput) {
    return this.prisma.db.internshipSupervisor.create({
      data,
      include: { organization: { select: { name: true } } },
    });
  }
  updateSupervisor(id: string, data: Prisma.InternshipSupervisorUncheckedUpdateInput) {
    return this.prisma.db.internshipSupervisor.update({
      where: { id },
      data,
      include: { organization: { select: { name: true } } },
    });
  }

  // ─── Stages ───
  internships(where: Prisma.InternshipWhereInput, page: { skip: number; take: number }) {
    const filter = { AND: [where, { deletedAt: null }] };
    return Promise.all([
      this.prisma.db.internship.findMany({
        where: filter,
        include: internshipInclude,
        orderBy: [{ startDate: 'desc' }, { id: 'asc' }],
        ...page,
      }),
      this.prisma.db.internship.count({ where: filter }),
    ]);
  }
  internship(id: string, where: Prisma.InternshipWhereInput = {}) {
    return this.prisma.db.internship.findFirst({
      where: { AND: [{ id, deletedAt: null }, where] },
      include: internshipInclude,
    });
  }
  createInternship(tx: TenantTransactionClient, data: Prisma.InternshipUncheckedCreateInput) {
    return tx.internship.create({ data, include: internshipInclude });
  }
  updateInternship(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.InternshipUncheckedUpdateInput,
  ) {
    return tx.internship.update({ where: { id }, data, include: internshipInclude });
  }
  /** Stages actifs d'un service qui chevauchent une période (contrôle de capacité). */
  unitLoad(careUnitId: string, start: Date, end: Date, excludeId?: string) {
    return this.prisma.db.internship.count({
      where: {
        careUnitId,
        deletedAt: null,
        status: { not: 'cancelled' },
        startDate: { lte: end },
        endDate: { gte: start },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }

  /** Stages d'un plan de rotations (extension santé). */
  rotationInternships(rotationPlanId: string) {
    return this.prisma.db.internship.findMany({
      where: { rotationPlanId, deletedAt: null, status: { not: 'cancelled' } },
      select: { id: true, studentId: true, rotationPeriod: true, careUnitId: true, status: true },
    });
  }
  softDelete(tx: TenantTransactionClient, ids: string[], userId: string | null) {
    return tx.internship.updateMany({
      where: { id: { in: ids } },
      data: { deletedAt: new Date(), updatedById: userId },
    });
  }

  // ─── Présences ───
  attendances(internshipId: string) {
    return this.prisma.db.internshipAttendance.findMany({
      where: { internshipId },
      orderBy: { date: 'asc' },
    });
  }
  upsertAttendance(
    tx: TenantTransactionClient,
    internshipId: string,
    date: Date,
    data: Omit<Prisma.InternshipAttendanceUncheckedCreateInput, 'internshipId' | 'date'>,
  ) {
    return tx.internshipAttendance.upsert({
      where: { internshipId_date: { internshipId, date } },
      create: { ...data, internshipId, date },
      update: { status: data.status, comment: data.comment, recordedById: data.recordedById },
    });
  }
}
