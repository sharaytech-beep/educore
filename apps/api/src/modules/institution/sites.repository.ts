import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Order = Record<string, 'asc' | 'desc'>[];
const notDeleted = { deletedAt: null };
const activeCount = { where: notDeleted };

/** Campus, départements et salles de l'établissement courant (filtrés par l'isolation Prisma et la RLS). */
@Injectable()
export class SitesRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  /** Effectifs du tableau de bord : éléments actifs (ni archivés ni supprimés). */
  async counts() {
    const active = { deletedAt: null, archivedAt: null };
    const [campuses, departments, rooms] = await Promise.all([
      this.prisma.db.campus.count({ where: active }),
      this.prisma.db.department.count({ where: active }),
      this.prisma.db.room.aggregate({
        where: active,
        _count: { _all: true },
        _sum: { capacity: true },
      }),
    ]);
    return {
      campuses,
      departments,
      rooms: rooms._count._all,
      capacity: rooms._sum.capacity ?? 0,
    };
  }

  /** Noms des campus et départements cités (portée des rôles, module 03). */
  async names(campusIds: string[], departmentIds: string[]) {
    const [campuses, departments] = await Promise.all([
      campusIds.length
        ? this.prisma.db.campus.findMany({
            where: { id: { in: campusIds } },
            select: { id: true, name: true },
          })
        : [],
      departmentIds.length
        ? this.prisma.db.department.findMany({
            where: { id: { in: departmentIds } },
            select: { id: true, name: true },
          })
        : [],
    ]);
    return [...campuses, ...departments];
  }

  // ─── Campus ───

  async listCampuses(params: {
    q?: string;
    includeArchived: boolean;
    orderBy: Order;
    skip: number;
    take: number;
  }) {
    const where: Prisma.CampusWhereInput = {
      ...notDeleted,
      ...(params.includeArchived ? {} : { archivedAt: null }),
      ...(params.q
        ? {
            OR: [
              { name: { contains: params.q, mode: 'insensitive' } },
              { code: { contains: params.q, mode: 'insensitive' } },
              { city: { contains: params.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.campus.count({ where }),
      this.prisma.db.campus.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: { _count: { select: { departments: activeCount, rooms: activeCount } } },
      }),
    ]);
    return { total, rows };
  }

  /** Campus actifs, pour le sélecteur du header. */
  campusOptions() {
    return this.prisma.db.campus.findMany({
      where: { ...notDeleted, archivedAt: null },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true },
    });
  }

  findCampus(id: string) {
    return this.prisma.db.campus.findFirst({
      where: { id, ...notDeleted },
      include: { _count: { select: { departments: activeCount, rooms: activeCount } } },
    });
  }

  createCampus(tx: TenantTransactionClient, data: Prisma.CampusUncheckedCreateInput) {
    return tx.campus.create({ data });
  }

  updateCampus(tx: TenantTransactionClient, id: string, data: Prisma.CampusUncheckedUpdateInput) {
    return tx.campus.update({ where: { id }, data });
  }

  /** Un seul campus principal : on retire l'indicateur aux autres avant de le poser. */
  async clearMainCampus(tx: TenantTransactionClient, exceptId?: string): Promise<void> {
    await tx.campus.updateMany({
      where: { isMain: true, ...notDeleted, ...(exceptId ? { id: { not: exceptId } } : {}) },
      data: { isMain: false },
    });
  }

  /** Données rattachées au campus (y compris archivées) : elles interdisent sa suppression. */
  async campusLinks(id: string): Promise<{ departments: number; rooms: number }> {
    const [departments, rooms] = await Promise.all([
      this.prisma.db.department.count({ where: { campusId: id, ...notDeleted } }),
      this.prisma.db.room.count({ where: { campusId: id, ...notDeleted } }),
    ]);
    return { departments, rooms };
  }

  // ─── Départements ───

  async listDepartments(params: {
    q?: string;
    campusId?: string;
    includeArchived: boolean;
    orderBy: Order;
    skip: number;
    take: number;
  }) {
    const where: Prisma.DepartmentWhereInput = {
      ...notDeleted,
      ...(params.includeArchived ? {} : { archivedAt: null }),
      ...(params.campusId ? { campusId: params.campusId } : {}),
      ...(params.q
        ? {
            OR: [
              { name: { contains: params.q, mode: 'insensitive' } },
              { code: { contains: params.q, mode: 'insensitive' } },
              { headName: { contains: params.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.department.count({ where }),
      this.prisma.db.department.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: { campus: { select: { name: true } } },
      }),
    ]);
    return { total, rows };
  }

  findDepartment(id: string) {
    return this.prisma.db.department.findFirst({
      where: { id, ...notDeleted },
      include: { campus: { select: { name: true } } },
    });
  }

  createDepartment(data: Prisma.DepartmentUncheckedCreateInput) {
    return this.prisma.db.department.create({
      data,
      include: { campus: { select: { name: true } } },
    });
  }

  updateDepartment(id: string, data: Prisma.DepartmentUncheckedUpdateInput) {
    return this.prisma.db.department.update({
      where: { id },
      data,
      include: { campus: { select: { name: true } } },
    });
  }

  // ─── Salles ───

  async listRooms(params: {
    q?: string;
    campusId?: string;
    type?: Prisma.RoomWhereInput['type'];
    includeArchived: boolean;
    orderBy: Order;
    skip: number;
    take: number;
  }) {
    const where: Prisma.RoomWhereInput = {
      ...notDeleted,
      ...(params.includeArchived ? {} : { archivedAt: null }),
      ...(params.campusId ? { campusId: params.campusId } : {}),
      ...(params.type ? { type: params.type } : {}),
      ...(params.q
        ? {
            OR: [
              { name: { contains: params.q, mode: 'insensitive' } },
              { building: { contains: params.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.room.count({ where }),
      this.prisma.db.room.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: { campus: { select: { name: true } } },
      }),
    ]);
    return { total, rows };
  }

  findRoom(id: string) {
    return this.prisma.db.room.findFirst({
      where: { id, ...notDeleted },
      include: { campus: { select: { name: true } } },
    });
  }

  createRoom(data: Prisma.RoomUncheckedCreateInput) {
    return this.prisma.db.room.create({ data, include: { campus: { select: { name: true } } } });
  }

  updateRoom(id: string, data: Prisma.RoomUncheckedUpdateInput) {
    return this.prisma.db.room.update({
      where: { id },
      data,
      include: { campus: { select: { name: true } } },
    });
  }

  // ─── Bâtiments ───

  listBuildings(params: { campusId?: string; includeArchived: boolean; q?: string }) {
    return this.prisma.db.building.findMany({
      where: {
        ...notDeleted,
        ...(params.includeArchived ? {} : { archivedAt: null }),
        ...(params.campusId ? { campusId: params.campusId } : {}),
        ...(params.q ? { name: { contains: params.q, mode: 'insensitive' } } : {}),
      },
      orderBy: [{ campus: { name: 'asc' } }, { name: 'asc' }],
      include: { campus: { select: { name: true } }, _count: { select: { rooms: activeCount } } },
    });
  }

  findBuilding(id: string) {
    return this.prisma.db.building.findFirst({
      where: { id, ...notDeleted },
      include: { campus: { select: { name: true } }, _count: { select: { rooms: activeCount } } },
    });
  }

  createBuilding(data: Prisma.BuildingUncheckedCreateInput) {
    return this.prisma.db.building.create({
      data,
      include: { campus: { select: { name: true } }, _count: { select: { rooms: activeCount } } },
    });
  }

  updateBuilding(id: string, data: Prisma.BuildingUncheckedUpdateInput) {
    return this.prisma.db.building.update({
      where: { id },
      data,
      include: { campus: { select: { name: true } }, _count: { select: { rooms: activeCount } } },
    });
  }

  /** Recopie le nom d'un bâtiment renommé sur ses salles (affichage des emplois du temps, examens…). */
  syncBuildingName(id: string, name: string) {
    return this.prisma.db.room.updateMany({ where: { buildingId: id }, data: { building: name } });
  }
}
