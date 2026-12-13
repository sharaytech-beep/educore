import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import {
  EQUIPMENT_CONDITION_LABELS,
  EQUIPMENT_STATUS_LABELS,
  type EquipmentDetailDto,
  type EquipmentInput,
  type EquipmentListQuery,
  type EquipmentRowDto,
  type EquipmentStatusInput,
  type FacilitiesOptionsDto,
  type FacilitiesOverviewDto,
  type PaginatedResult,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  paginated,
  skipTake,
  todayIso,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { NumberingService } from '../institution/numbering.service';
import { FacilitiesAudit as A } from './facilities.permissions';
import { equipmentRowDto, fullName, incidentDto, iso, jobDto } from './facilities.mappers';
import { FacilitiesRepository } from './facilities.repository';

const DAY_MS = 86_400_000;
const date = (v: string | null | undefined) => (v ? fromIsoDate(v) : null);

/**
 * Inventaire du matériel (module 23b) : numéro d'inventaire attribué par la numérotation de l'établissement,
 * emplacement (campus, salle), attribution à une personne, état ; chaque changement est écrit dans l'historique
 * de l'équipement. Un matériel réformé reste dans l'inventaire et son historique, il n'est plus modifiable.
 */
@Injectable()
export class EquipmentService {
  constructor(
    private readonly repository: FacilitiesRepository,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  /** Choix des formulaires ; les comptes (attribution) ne sont donnés qu'à la logistique. */
  async options(withAccounts: boolean): Promise<FacilitiesOptionsDto> {
    const [campuses, rooms, accounts] = await Promise.all([
      this.repository.campuses(),
      this.repository.rooms(),
      withAccounts ? this.repository.memberAccounts() : Promise.resolve([]),
    ]);
    return {
      campuses,
      rooms,
      accounts: accounts.map(({ user: u }) => ({
        id: u.id,
        name: `${u.lastName} ${u.firstName}`.trim() || u.email,
        email: u.email,
      })),
    };
  }

  async overview(): Promise<FacilitiesOverviewDto> {
    const today = todayIso();
    const now = fromIsoDate(today);
    const [
      [byStatus, byCategory, value],
      [planned, overdue, cost],
      [open, urgent],
      warranty,
      buildings,
    ] = await Promise.all([
      this.repository.equipmentStats(),
      this.repository.maintenanceStats(now, fromIsoDate(`${today.slice(0, 4)}-01-01`)),
      this.repository.incidentStats(),
      this.repository.warrantyEnding(now, new Date(now.getTime() + 60 * DAY_MS)),
      this.repository.buildingsOverview(),
    ]);
    const count = (s: string) => byStatus.find((r) => r.status === s)?._count._all ?? 0;
    return {
      equipment: {
        total: count('in_service') + count('in_repair') + count('out_of_service'),
        inService: count('in_service'),
        inRepair: count('in_repair'),
        outOfService: count('out_of_service'),
      },
      inventoryValue: value._sum.purchaseCost ?? 0,
      warrantyEnding: warranty,
      incidents: { open, urgent },
      maintenance: { planned, overdue, costThisYear: cost._sum.cost ?? 0 },
      byCategory: byCategory
        .map((r) => ({ category: r.category, count: r._count._all }))
        .sort((a, b) => b.count - a.count),
      buildings: buildings.map((b) => ({
        id: b.id,
        name: b.name,
        campusName: b.campus.name,
        floors: b.floors,
        rooms: b.rooms.length,
        equipment: b.rooms.reduce((n, r) => n + r._count.equipment, 0),
      })),
    };
  }

  async list(query: EquipmentListQuery): Promise<PaginatedResult<EquipmentRowDto>> {
    const today = fromIsoDate(todayIso());
    const where: Prisma.EquipmentWhereInput = {
      ...(query.status ? { status: query.status } : { status: { not: 'disposed' } }),
      ...(query.category ? { category: query.category } : {}),
      ...(query.campusId ? { campusId: query.campusId } : {}),
      ...(query.roomId ? { roomId: query.roomId } : {}),
      ...(query.warrantyEnding === 'true'
        ? { warrantyEndsOn: { gte: today, lte: new Date(today.getTime() + 60 * DAY_MS) } }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { inventoryNumber: { contains: query.q, mode: 'insensitive' } },
              { serialNumber: { contains: query.q, mode: 'insensitive' } },
              { brand: { contains: query.q, mode: 'insensitive' } },
              { room: { name: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const key = query.sort?.replace(/^-/, '');
    const direction = query.sort?.startsWith('-') ? 'desc' : 'asc';
    const orderBy: Prisma.EquipmentOrderByWithRelationInput[] =
      key && ['inventoryNumber', 'name', 'category', 'status', 'warrantyEndsOn'].includes(key)
        ? [{ [key]: direction }]
        : [{ inventoryNumber: 'asc' }];
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.listEquipment(where, orderBy, skip, take);
    return paginated(rows.map(equipmentRowDto), total, query);
  }

  async get(id: string): Promise<EquipmentDetailDto> {
    const e = await this.repository.findEquipment(id);
    if (!e) throw notFound('Matériel introuvable.');
    const [events, jobs, incidents] = await Promise.all([
      this.repository.events(id),
      this.repository.equipmentJobs(id),
      this.repository.equipmentIncidents(id),
    ]);
    const authorIds = [
      ...events.map((ev) => ev.createdById),
      ...incidents.map((i) => i.resolvedById),
    ].filter((v): v is string => !!v);
    const names = new Map(
      (await this.repository.userNames([...new Set(authorIds)])).map((u) => [u.id, fullName(u)]),
    );
    const today = todayIso();
    const me = currentUserId();
    return {
      ...equipmentRowDto(e),
      purchasedOn: iso(e.purchasedOn),
      purchaseCost: e.purchaseCost,
      supplier: e.supplier,
      notes: e.notes,
      disposedOn: iso(e.disposedOn),
      disposalReason: e.disposalReason,
      createdAt: e.createdAt.toISOString(),
      events: events.map((ev) => ({
        id: ev.id,
        kind: ev.kind,
        summary: ev.summary,
        author: ev.createdById ? (names.get(ev.createdById) ?? null) : null,
        createdAt: ev.createdAt.toISOString(),
      })),
      maintenance: jobs.map((j) => jobDto(j, today)),
      incidents: incidents.map((i) => incidentDto(i, me, names)),
    };
  }

  /** Lieu et personne : campus actif, salle de ce campus, compte membre de l'établissement. */
  private async checkPlace(input: EquipmentInput): Promise<{ roomName: string | null }> {
    const campus = await this.repository.findCampus(input.campusId);
    if (!campus) throw notFound('Campus introuvable.');
    if (campus.archivedAt) throw conflict('CAMPUS_ARCHIVED', 'Ce campus est archivé.');
    let roomName: string | null = null;
    if (input.roomId) {
      const room = await this.repository.findRoom(input.roomId);
      if (!room) throw notFound('Salle introuvable.');
      if (room.campusId !== input.campusId) {
        throw conflict('ROOM_CAMPUS_MISMATCH', 'Cette salle appartient à un autre campus.');
      }
      roomName = room.building ? `${room.name} (${room.building})` : room.name;
    }
    if (input.assignedUserId && !(await this.repository.memberUser(input.assignedUserId))) {
      throw notFound('Ce compte ne fait pas partie de l’établissement.');
    }
    return { roomName };
  }

  private data(input: EquipmentInput) {
    return {
      name: input.name,
      category: input.category,
      brand: input.brand ?? null,
      model: input.model ?? null,
      serialNumber: input.serialNumber ?? null,
      campusId: input.campusId,
      roomId: input.roomId ?? null,
      assignedUserId: input.assignedUserId ?? null,
      condition: input.condition,
      purchasedOn: date(input.purchasedOn),
      purchaseCost: input.purchaseCost ?? null,
      supplier: input.supplier ?? null,
      warrantyEndsOn: date(input.warrantyEndsOn),
      notes: input.notes ?? null,
      updatedById: currentUserId(),
    };
  }

  private event(tx: TenantTransactionClient, equipmentId: string, kind: string, summary: string) {
    return this.repository.addEvent(tx, {
      institutionId: currentInstitutionId(),
      equipmentId,
      kind,
      summary,
      createdById: currentUserId(),
    });
  }

  async create(input: EquipmentInput): Promise<EquipmentDetailDto> {
    const { roomName } = await this.checkPlace(input);
    const id = await this.repository.tx(async (tx) => {
      const inventoryNumber = await this.numbering.next('equipment_tag', { client: tx });
      const row = await this.repository.createEquipment(tx, {
        ...this.data(input),
        institutionId: currentInstitutionId(),
        inventoryNumber,
        createdById: currentUserId(),
      });
      await this.event(
        tx,
        row.id,
        'created',
        `Entré à l’inventaire${roomName ? ` — ${roomName}` : ''} (état : ${EQUIPMENT_CONDITION_LABELS[input.condition].toLowerCase()}).`,
      );
      return row.id;
    });
    await this.audit.log({
      action: A.equipmentCreated,
      entity: 'equipment',
      entityId: id,
      after: input,
    });
    return this.get(id);
  }

  async update(id: string, input: EquipmentInput): Promise<EquipmentDetailDto> {
    const before = await this.repository.findEquipment(id);
    if (!before) throw notFound('Matériel introuvable.');
    if (before.status === 'disposed') {
      throw conflict('EQUIPMENT_DISPOSED', 'Ce matériel est réformé : il ne se modifie plus.');
    }
    const { roomName } = await this.checkPlace(input);
    const roomId = input.roomId ?? null;
    const assignedUserId = input.assignedUserId ?? null;
    const assignee = assignedUserId
      ? (await this.repository.userNames([assignedUserId]))[0]
      : undefined;
    await this.repository.tx(async (tx) => {
      await this.repository.updateEquipment(tx, id, this.data(input));
      if (roomId !== before.roomId || input.campusId !== before.campusId) {
        await this.event(tx, id, 'moved', `Déplacé vers ${roomName ?? 'le campus (sans salle)'}.`);
      }
      if (assignedUserId !== before.assignedUserId) {
        await this.event(
          tx,
          id,
          'assigned',
          assignee ? `Confié à ${fullName(assignee)}.` : 'Rendu (plus attribué à une personne).',
        );
      }
      if (input.condition !== before.condition) {
        await this.event(
          tx,
          id,
          'condition',
          `État : ${EQUIPMENT_CONDITION_LABELS[before.condition].toLowerCase()} → ${EQUIPMENT_CONDITION_LABELS[input.condition].toLowerCase()}.`,
        );
      }
    });
    await this.audit.log({
      action: A.equipmentUpdated,
      entity: 'equipment',
      entityId: id,
      before: equipmentRowDto(before),
      after: input,
    });
    return this.get(id);
  }

  async changeStatus(id: string, input: EquipmentStatusInput): Promise<EquipmentDetailDto> {
    const before = await this.repository.findEquipment(id);
    if (!before) throw notFound('Matériel introuvable.');
    if (before.status === 'disposed') {
      throw conflict('EQUIPMENT_DISPOSED', 'Ce matériel est réformé : son état ne change plus.');
    }
    if (input.status === before.status && !input.condition) return this.get(id);
    if (
      input.status === 'disposed' &&
      input.date &&
      before.purchasedOn &&
      input.date < iso(before.purchasedOn)!
    ) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'INVALID_DATE',
        'La date de réforme précède l’achat.',
      );
    }
    await this.repository.tx(async (tx) => {
      await this.repository.updateEquipment(tx, id, {
        status: input.status,
        ...(input.condition ? { condition: input.condition } : {}),
        ...(input.status === 'disposed'
          ? {
              disposedOn: fromIsoDate(input.date!),
              disposalReason: input.note,
              assignedUserId: null,
            }
          : {}),
        updatedById: currentUserId(),
      });
      const label = EQUIPMENT_STATUS_LABELS[input.status].toLowerCase();
      await this.event(
        tx,
        id,
        'status',
        input.status === before.status
          ? `État : ${EQUIPMENT_CONDITION_LABELS[input.condition!].toLowerCase()}.`
          : `${EQUIPMENT_STATUS_LABELS[before.status]} → ${label}${input.note ? ` : ${input.note}` : '.'}`,
      );
    });
    await this.audit.log({
      action: A.equipmentStatusChanged,
      entity: 'equipment',
      entityId: id,
      before: { status: before.status, condition: before.condition },
      after: input,
    });
    return this.get(id);
  }

  /** Matériel en service d'une salle, pour désigner l'objet d'un signalement (numéro et nom seulement). */
  async inRoom(roomId: string): Promise<Array<{ id: string; label: string }>> {
    const [rows] = await this.repository.listEquipment(
      { roomId, status: { not: 'disposed' } },
      [{ name: 'asc' }],
      0,
      500,
    );
    return rows.map((e) => ({ id: e.id, label: `${e.name} (${e.inventoryNumber})` }));
  }

  /** Écrit un fait dans l'historique d'un équipement depuis la maintenance ou les incidents (même transaction). */
  async record(tx: TenantTransactionClient, equipmentId: string, kind: string, summary: string) {
    await this.event(tx, equipmentId, kind, summary);
  }
}
