import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

const EQUIPMENT_ROW = {
  campus: { select: { name: true } },
  room: { select: { name: true, building: true } },
  assignedUser: { select: { firstName: true, lastName: true, email: true } },
  _count: { select: { incidents: { where: { status: { in: ['open', 'in_progress'] } } } } },
} satisfies Prisma.EquipmentInclude;

const JOB_ROW = {
  equipment: { select: { inventoryNumber: true, name: true } },
  room: { select: { name: true } },
} satisfies Prisma.MaintenanceJobInclude;

const INCIDENT_ROW = {
  campus: { select: { name: true } },
  room: { select: { name: true, building: true } },
  equipment: { select: { inventoryNumber: true, name: true } },
  reportedBy: { select: { firstName: true, lastName: true, email: true } },
} satisfies Prisma.IncidentInclude;

/**
 * Infrastructures (module 23b) : accès Prisma seulement ici. Filtre de l'établissement automatique (RLS).
 * Campus, bâtiments et salles appartiennent au module 02 : ils ne sont ici que lus (contrôles et libellés).
 */
@Injectable()
export class FacilitiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  // ─── Lieux et comptes (lecture) ───

  campuses() {
    return this.prisma.db.campus.findMany({
      where: { deletedAt: null, archivedAt: null },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  }

  findCampus(id: string) {
    return this.prisma.db.campus.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true, archivedAt: true },
    });
  }

  rooms() {
    return this.prisma.db.room.findMany({
      where: { deletedAt: null, archivedAt: null },
      orderBy: [{ building: 'asc' }, { floor: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, campusId: true, building: true, floor: true },
    });
  }

  findRoom(id: string) {
    return this.prisma.db.room.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true, campusId: true, building: true, archivedAt: true },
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

  memberUser(userId: string) {
    return this.prisma.db.userInstitution.findFirst({
      where: { userId, status: 'active' },
      select: { userId: true },
    });
  }

  userNames(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.db.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
  }

  buildingsOverview() {
    return this.prisma.db.building.findMany({
      where: { deletedAt: null, archivedAt: null },
      orderBy: [{ campus: { name: 'asc' } }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        floors: true,
        campus: { select: { name: true } },
        rooms: {
          where: { deletedAt: null, archivedAt: null },
          select: {
            _count: {
              select: { equipment: { where: { deletedAt: null, status: { not: 'disposed' } } } },
            },
          },
        },
      },
    });
  }

  // ─── Équipements ───

  listEquipment(
    where: Prisma.EquipmentWhereInput,
    orderBy: Prisma.EquipmentOrderByWithRelationInput[],
    skip: number,
    take: number,
  ) {
    const filter = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.equipment.findMany({
        where: filter,
        orderBy,
        skip,
        take,
        include: EQUIPMENT_ROW,
      }),
      this.prisma.db.equipment.count({ where: filter }),
    ]);
  }

  findEquipment(id: string) {
    return this.prisma.db.equipment.findFirst({
      where: { id, deletedAt: null },
      include: EQUIPMENT_ROW,
    });
  }

  createEquipment(tx: TenantTransactionClient, data: Prisma.EquipmentUncheckedCreateInput) {
    return tx.equipment.create({ data });
  }

  updateEquipment(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.EquipmentUncheckedUpdateInput,
  ) {
    return tx.equipment.update({ where: { id }, data });
  }

  addEvent(
    tx: TenantTransactionClient,
    data: {
      institutionId: string;
      equipmentId: string;
      kind: string;
      summary: string;
      createdById: string | null;
    },
  ) {
    return tx.equipmentEvent.create({ data });
  }

  events(equipmentId: string) {
    return this.prisma.db.equipmentEvent.findMany({
      where: { equipmentId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  equipmentStats() {
    return Promise.all([
      this.prisma.db.equipment.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.db.equipment.groupBy({
        by: ['category'],
        where: { deletedAt: null, status: { not: 'disposed' } },
        _count: { _all: true },
      }),
      this.prisma.db.equipment.aggregate({
        where: { deletedAt: null, status: { not: 'disposed' } },
        _sum: { purchaseCost: true },
      }),
    ]);
  }

  // ─── Maintenance ───

  listJobs(where: Prisma.MaintenanceJobWhereInput, skip: number, take: number) {
    return Promise.all([
      this.prisma.db.maintenanceJob.findMany({
        where,
        orderBy: [{ status: 'asc' }, { scheduledOn: 'asc' }],
        skip,
        take,
        include: JOB_ROW,
      }),
      this.prisma.db.maintenanceJob.count({ where }),
    ]);
  }

  equipmentJobs(equipmentId: string) {
    return this.prisma.db.maintenanceJob.findMany({
      where: { equipmentId },
      orderBy: { scheduledOn: 'desc' },
      include: JOB_ROW,
    });
  }

  findJob(id: string) {
    return this.prisma.db.maintenanceJob.findFirst({ where: { id }, include: JOB_ROW });
  }

  createJob(tx: TenantTransactionClient, data: Prisma.MaintenanceJobUncheckedCreateInput) {
    return tx.maintenanceJob.create({ data });
  }

  updateJob(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.MaintenanceJobUncheckedUpdateInput,
  ) {
    return tx.maintenanceJob.update({ where: { id }, data });
  }

  maintenanceStats(today: Date, yearStart: Date) {
    return Promise.all([
      this.prisma.db.maintenanceJob.count({ where: { status: 'planned' } }),
      this.prisma.db.maintenanceJob.count({
        where: { status: 'planned', scheduledOn: { lt: today } },
      }),
      this.prisma.db.maintenanceJob.aggregate({
        where: { status: 'done', completedOn: { gte: yearStart } },
        _sum: { cost: true },
      }),
    ]);
  }

  // ─── Incidents ───

  listIncidents(where: Prisma.IncidentWhereInput, skip: number, take: number) {
    return Promise.all([
      this.prisma.db.incident.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take,
        include: INCIDENT_ROW,
      }),
      this.prisma.db.incident.count({ where }),
    ]);
  }

  equipmentIncidents(equipmentId: string) {
    return this.prisma.db.incident.findMany({
      where: { equipmentId },
      orderBy: { createdAt: 'desc' },
      include: INCIDENT_ROW,
    });
  }

  findIncident(id: string, client: TenantTransactionClient | PrismaService['db'] = this.prisma.db) {
    return client.incident.findFirst({ where: { id }, include: INCIDENT_ROW });
  }

  createIncident(tx: TenantTransactionClient, data: Prisma.IncidentUncheckedCreateInput) {
    return tx.incident.create({ data });
  }

  updateIncident(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.IncidentUncheckedUpdateInput,
  ) {
    return tx.incident.update({ where: { id }, data });
  }

  incidentStats() {
    return Promise.all([
      this.prisma.db.incident.count({ where: { status: { in: ['open', 'in_progress'] } } }),
      this.prisma.db.incident.count({
        where: { status: { in: ['open', 'in_progress'] }, priority: 'urgent' },
      }),
    ]);
  }

  warrantyEnding(from: Date, to: Date) {
    return this.prisma.db.equipment.count({
      where: {
        deletedAt: null,
        status: { not: 'disposed' },
        warrantyEndsOn: { gte: from, lte: to },
      },
    });
  }
}
