import { PlanLimitsService } from '../../core/plans/plan-limits.service';
import { Injectable } from '@nestjs/common';
import type { Building, Campus, Department, Room } from '@educore/database';
import type {
  ArchivableListQuery,
  BuildingDto,
  BuildingInput,
  BuildingListQuery,
  CampusDto,
  CampusOption,
  CampusInput,
  DepartmentDto,
  DepartmentInput,
  DepartmentListQuery,
  PaginatedResult,
  RoomDto,
  RoomInput,
  RoomListQuery,
  UpdateBuildingInput,
  UpdateCampusInput,
  UpdateDepartmentInput,
  UpdateRoomInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { SessionService } from '../../core/auth/session.service';
import { activeCampusId, requireContext } from '../../core/context/request-context';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  isUniqueViolation,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  violatedConstraint,
} from './common';
import { InstitutionEvents } from './institution.events';
import { SitesRepository } from './sites.repository';

type CampusWithCounts = Campus & { _count: { departments: number; rooms: number } };
type WithCampus<T> = T & { campus: { name: string } };

function campusDto(row: CampusWithCounts): CampusDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    addressLine: row.addressLine,
    city: row.city,
    phone: row.phone,
    email: row.email,
    managerName: row.managerName,
    isMain: row.isMain,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    departmentCount: row._count.departments,
    roomCount: row._count.rooms,
  };
}

function departmentDto(row: WithCampus<Department>): DepartmentDto {
  return {
    id: row.id,
    campusId: row.campusId,
    campusName: row.campus.name,
    code: row.code,
    name: row.name,
    headName: row.headName,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

function roomDto(row: WithCampus<Room>): RoomDto {
  return {
    id: row.id,
    campusId: row.campusId,
    campusName: row.campus.name,
    building: row.building,
    buildingId: row.buildingId,
    floor: row.floor,
    name: row.name,
    type: row.type,
    capacity: row.capacity,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

function buildingDto(row: WithCampus<Building> & { _count: { rooms: number } }): BuildingDto {
  return {
    id: row.id,
    campusId: row.campusId,
    campusName: row.campus.name,
    name: row.name,
    floors: row.floors,
    description: row.description,
    roomCount: row._count.rooms,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

const CODE_TAKEN = (what: string) =>
  conflict('CODE_TAKEN', `Ce code est déjà utilisé par un autre ${what}.`);

/**
 * Campus, départements et salles. Règle PRD : on ne supprime pas un élément qui a des données liées,
 * on l'archive (il disparaît des listes et des choix, ses données restent).
 */
@Injectable()
export class SitesService {
  constructor(
    private readonly repository: SitesRepository,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
    private readonly limits: PlanLimitsService,
  ) {}

  // ─── Sélecteur de campus du header (module 05) ───

  /**
   * Campus actifs et campus choisi. Un campus archivé depuis son choix n'est plus proposé : la sélection retombe
   * alors sur « tous les campus ».
   */
  async campusOptions(): Promise<{ selected: CampusOption | null; campuses: CampusOption[] }> {
    if (!requireContext().institutionId) return { selected: null, campuses: [] };
    const campuses = await this.repository.campusOptions();
    const chosen = activeCampusId();
    return { selected: campuses.find((c) => c.id === chosen) ?? null, campuses };
  }

  async selectCampus(campusId: string | null): Promise<CampusOption | null> {
    currentInstitutionId();
    let option: CampusOption | null = null;
    if (campusId) {
      const row = await this.repository.findCampus(campusId);
      if (!row || row.archivedAt) throw notFound('Campus introuvable.');
      option = { id: row.id, name: row.name, code: row.code };
    }
    const sessionId = requireContext().sessionId;
    if (sessionId) await this.sessions.setActiveCampus(sessionId, option?.id ?? null);
    return option;
  }

  // ─── Campus ───

  counts() {
    return this.repository.counts();
  }

  /**
   * Contrat public (module 03) : noms des campus et départements de l'établissement courant, par identifiant.
   * Un identifiant d'un autre établissement est absent du résultat (isolation).
   */
  async scopeNames(campusIds: string[], departmentIds: string[]): Promise<Map<string, string>> {
    const rows = await this.repository.names([...new Set(campusIds)], [...new Set(departmentIds)]);
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  async listCampuses(query: ArchivableListQuery): Promise<PaginatedResult<CampusDto>> {
    const { total, rows } = await this.repository.listCampuses({
      q: query.q,
      includeArchived: query.includeArchived,
      orderBy: orderByFrom(
        query.sort,
        ['name', 'code', 'city', 'createdAt'],
        [{ isMain: 'desc' }, { name: 'asc' }],
      ),
      ...skipTake(query),
    });
    return paginated(rows.map(campusDto), total, query);
  }

  async getCampus(id: string): Promise<CampusDto> {
    return campusDto(await this.campus(id));
  }

  async createCampus(input: CampusInput): Promise<CampusDto> {
    await this.limits.assertCanAdd('campuses');
    try {
      const created = await this.repository.tx(async (tx) => {
        if (input.isMain) await this.repository.clearMainCampus(tx);
        const row = await this.repository.createCampus(tx, {
          ...input,
          institutionId: currentInstitutionId(),
          createdById: currentUserId(),
        });
        await this.audit.log(
          {
            action: InstitutionEvents.campusCreated,
            entity: 'campus',
            entityId: row.id,
            after: input,
          },
          tx,
        );
        return row;
      });
      return this.getCampus(created.id);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('campus');
      throw error;
    }
  }

  async updateCampus(id: string, input: UpdateCampusInput): Promise<CampusDto> {
    const before = await this.campus(id);
    try {
      await this.repository.tx(async (tx) => {
        if (input.isMain) await this.repository.clearMainCampus(tx, id);
        await this.repository.updateCampus(tx, id, { ...input, updatedById: currentUserId() });
        await this.audit.log(
          {
            action: InstitutionEvents.campusUpdated,
            entity: 'campus',
            entityId: id,
            before: campusDto(before),
            after: input,
          },
          tx,
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('campus');
      throw error;
    }
    return this.getCampus(id);
  }

  async archiveCampus(id: string, archived: boolean): Promise<CampusDto> {
    const before = await this.campus(id);
    if (archived && before.isMain) {
      throw conflict(
        'MAIN_CAMPUS',
        'Le campus principal ne peut pas être archivé : désignez d’abord un autre campus principal.',
      );
    }
    await this.repository.tx(async (tx) => {
      await this.repository.updateCampus(tx, id, {
        archivedAt: archived ? new Date() : null,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: archived ? InstitutionEvents.campusArchived : InstitutionEvents.campusRestored,
          entity: 'campus',
          entityId: id,
        },
        tx,
      );
    });
    return this.getCampus(id);
  }

  async deleteCampus(id: string): Promise<void> {
    const before = await this.campus(id);
    const links = await this.repository.campusLinks(id);
    if (links.departments > 0 || links.rooms > 0) {
      throw conflict(
        'HAS_LINKED_DATA',
        'Ce campus a des départements ou des salles : archivez-le plutôt que de le supprimer.',
        links,
      );
    }
    await this.repository.tx(async (tx) => {
      await this.repository.updateCampus(tx, id, {
        deletedAt: new Date(),
        isMain: false,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: InstitutionEvents.campusDeleted,
          entity: 'campus',
          entityId: id,
          before: campusDto(before),
        },
        tx,
      );
    });
  }

  // ─── Départements ───

  async listDepartments(query: DepartmentListQuery): Promise<PaginatedResult<DepartmentDto>> {
    const { total, rows } = await this.repository.listDepartments({
      q: query.q,
      campusId: query.campusId ?? activeCampusId(),
      includeArchived: query.includeArchived,
      orderBy: orderByFrom(query.sort, ['name', 'code', 'createdAt'], [{ name: 'asc' }]),
      ...skipTake(query),
    });
    return paginated(rows.map(departmentDto), total, query);
  }

  async getDepartment(id: string): Promise<DepartmentDto> {
    return departmentDto(await this.department(id));
  }

  async createDepartment(input: DepartmentInput): Promise<DepartmentDto> {
    await this.usableCampus(input.campusId);
    try {
      const row = await this.repository.createDepartment({
        ...input,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: InstitutionEvents.departmentCreated,
        entity: 'department',
        entityId: row.id,
        after: input,
      });
      return departmentDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('département');
      throw error;
    }
  }

  async updateDepartment(id: string, input: UpdateDepartmentInput): Promise<DepartmentDto> {
    const before = await this.department(id);
    if (input.campusId && input.campusId !== before.campusId)
      await this.usableCampus(input.campusId);
    try {
      const row = await this.repository.updateDepartment(id, {
        ...input,
        updatedById: currentUserId(),
      });
      await this.audit.log({
        action: InstitutionEvents.departmentUpdated,
        entity: 'department',
        entityId: id,
        before: departmentDto(before),
        after: input,
      });
      return departmentDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('département');
      throw error;
    }
  }

  async archiveDepartment(id: string, archived: boolean): Promise<DepartmentDto> {
    const before = await this.department(id);
    if (!archived) await this.usableCampus(before.campusId);
    const row = await this.repository.updateDepartment(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived
        ? InstitutionEvents.departmentArchived
        : InstitutionEvents.departmentRestored,
      entity: 'department',
      entityId: id,
    });
    return departmentDto(row);
  }

  /**
   * Aucun module ne référence encore les départements : la suppression est permise. Les modules suivants
   * (filières, enseignants) ajouteront ici leur contrôle de données liées.
   */
  async deleteDepartment(id: string): Promise<void> {
    const before = await this.department(id);
    await this.repository.updateDepartment(id, {
      deletedAt: new Date(),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: InstitutionEvents.departmentDeleted,
      entity: 'department',
      entityId: id,
      before: departmentDto(before),
    });
  }

  // ─── Salles ───

  async listRooms(query: RoomListQuery): Promise<PaginatedResult<RoomDto>> {
    const { total, rows } = await this.repository.listRooms({
      q: query.q,
      campusId: query.campusId ?? activeCampusId(),
      type: query.type,
      includeArchived: query.includeArchived,
      orderBy: orderByFrom(
        query.sort,
        ['name', 'building', 'capacity', 'type', 'createdAt'],
        [{ building: 'asc' }, { name: 'asc' }],
      ),
      ...skipTake(query),
    });
    return paginated(rows.map(roomDto), total, query);
  }

  async getRoom(id: string): Promise<RoomDto> {
    return roomDto(await this.room(id));
  }

  async createRoom(input: RoomInput): Promise<RoomDto> {
    await this.usableCampus(input.campusId);
    const location = await this.roomBuilding(input.campusId, input.buildingId, input.building);
    try {
      const row = await this.repository.createRoom({
        ...input,
        ...location,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: InstitutionEvents.roomCreated,
        entity: 'room',
        entityId: row.id,
        after: input,
      });
      return roomDto(row);
    } catch (error) {
      throw this.roomError(error);
    }
  }

  async updateRoom(id: string, input: UpdateRoomInput): Promise<RoomDto> {
    const before = await this.room(id);
    const campusChanged = !!input.campusId && input.campusId !== before.campusId;
    if (campusChanged) await this.usableCampus(input.campusId!);
    const campusId = input.campusId ?? before.campusId;
    // Bâtiment : choisi (ou retiré) ; un changement de campus sans nouveau bâtiment le retire.
    const location =
      input.buildingId !== undefined
        ? await this.roomBuilding(campusId, input.buildingId, input.building)
        : campusChanged && before.buildingId
          ? { buildingId: null, building: null }
          : input.building !== undefined && !before.buildingId
            ? { building: input.building }
            : {};
    const { building: _text, buildingId: _id, ...rest } = input;
    try {
      const row = await this.repository.updateRoom(id, {
        ...rest,
        ...location,
        updatedById: currentUserId(),
      });
      await this.audit.log({
        action: InstitutionEvents.roomUpdated,
        entity: 'room',
        entityId: id,
        before: roomDto(before),
        after: input,
      });
      return roomDto(row);
    } catch (error) {
      throw this.roomError(error);
    }
  }

  async archiveRoom(id: string, archived: boolean): Promise<RoomDto> {
    const before = await this.room(id);
    if (!archived) await this.usableCampus(before.campusId);
    const row = await this.repository.updateRoom(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived ? InstitutionEvents.roomArchived : InstitutionEvents.roomRestored,
      entity: 'room',
      entityId: id,
    });
    return roomDto(row);
  }

  /** Emplois du temps au module 10 : leur contrôle de données liées s'ajoutera ici. */
  async deleteRoom(id: string): Promise<void> {
    const before = await this.room(id);
    await this.repository.updateRoom(id, { deletedAt: new Date(), updatedById: currentUserId() });
    await this.audit.log({
      action: InstitutionEvents.roomDeleted,
      entity: 'room',
      entityId: id,
      before: roomDto(before),
    });
  }

  // ─── Bâtiments (module 23b) ───

  async listBuildings(query: BuildingListQuery): Promise<BuildingDto[]> {
    const rows = await this.repository.listBuildings({
      campusId: query.campusId,
      includeArchived: query.includeArchived,
      q: query.q,
    });
    return rows.map(buildingDto);
  }

  async createBuilding(input: BuildingInput): Promise<BuildingDto> {
    await this.usableCampus(input.campusId);
    try {
      const row = await this.repository.createBuilding({
        ...input,
        description: input.description ?? null,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: InstitutionEvents.buildingCreated,
        entity: 'building',
        entityId: row.id,
        after: input,
      });
      return buildingDto(row);
    } catch (error) {
      throw this.buildingError(error);
    }
  }

  async updateBuilding(id: string, input: UpdateBuildingInput): Promise<BuildingDto> {
    const before = await this.building(id);
    if (input.campusId && input.campusId !== before.campusId) {
      if (before._count.rooms > 0) {
        throw conflict(
          'BUILDING_IN_USE',
          'Ce bâtiment a des salles : il ne peut pas changer de campus.',
        );
      }
      await this.usableCampus(input.campusId);
    }
    try {
      const row = await this.repository.updateBuilding(id, {
        ...input,
        updatedById: currentUserId(),
      });
      if (input.name && input.name !== before.name) {
        await this.repository.syncBuildingName(id, row.name);
      }
      await this.audit.log({
        action: InstitutionEvents.buildingUpdated,
        entity: 'building',
        entityId: id,
        before: buildingDto(before),
        after: input,
      });
      return buildingDto(row);
    } catch (error) {
      throw this.buildingError(error);
    }
  }

  async archiveBuilding(id: string, archived: boolean): Promise<BuildingDto> {
    const before = await this.building(id);
    if (!archived) await this.usableCampus(before.campusId);
    const row = await this.repository.updateBuilding(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived ? InstitutionEvents.buildingArchived : InstitutionEvents.buildingRestored,
      entity: 'building',
      entityId: id,
    });
    return buildingDto(row);
  }

  /** Un bâtiment qui a des salles s'archive, il ne se supprime pas. */
  async deleteBuilding(id: string): Promise<void> {
    const before = await this.building(id);
    if (before._count.rooms > 0) {
      throw conflict('BUILDING_IN_USE', 'Ce bâtiment a des salles : archivez-le plutôt.');
    }
    await this.repository.updateBuilding(id, {
      deletedAt: new Date(),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: InstitutionEvents.buildingDeleted,
      entity: 'building',
      entityId: id,
      before: buildingDto(before),
    });
  }

  private async building(id: string) {
    const row = await this.repository.findBuilding(id);
    if (!row) throw notFound('Bâtiment introuvable.');
    return row;
  }

  /** Bâtiment d'une salle : du même campus et actif ; son nom est recopié dans `building`. */
  private async roomBuilding(
    campusId: string,
    buildingId: string | null | undefined,
    text: string | null | undefined,
  ): Promise<{ buildingId?: string | null; building?: string | null }> {
    if (!buildingId) return buildingId === null ? { buildingId: null, building: text ?? null } : {};
    const row = await this.repository.findBuilding(buildingId);
    if (!row) throw notFound('Bâtiment introuvable.');
    if (row.campusId !== campusId) {
      throw conflict('BUILDING_CAMPUS_MISMATCH', 'Ce bâtiment appartient à un autre campus.');
    }
    if (row.archivedAt) throw conflict('BUILDING_ARCHIVED', 'Ce bâtiment est archivé.');
    return { buildingId: row.id, building: row.name };
  }

  private buildingError(error: unknown): unknown {
    if (isUniqueViolation(error) || violatedConstraint(error, ['buildings_name_key'])) {
      return conflict('BUILDING_NAME_TAKEN', 'Un bâtiment porte déjà ce nom sur ce campus.');
    }
    return error;
  }

  // ─── Outils ───

  private async campus(id: string): Promise<CampusWithCounts> {
    const row = await this.repository.findCampus(id);
    if (!row) throw notFound('Campus introuvable.');
    return row;
  }

  /** Un département ou une salle ne se crée (ou ne se restaure) que dans un campus actif. */
  private async usableCampus(id: string): Promise<void> {
    const row = await this.repository.findCampus(id);
    if (!row) throw notFound('Campus introuvable.');
    if (row.archivedAt) {
      throw conflict('CAMPUS_ARCHIVED', 'Ce campus est archivé : restaurez-le d’abord.');
    }
  }

  private async department(id: string) {
    const row = await this.repository.findDepartment(id);
    if (!row) throw notFound('Département introuvable.');
    return row;
  }

  private async room(id: string) {
    const row = await this.repository.findRoom(id);
    if (!row) throw notFound('Salle introuvable.');
    return row;
  }

  private roomError(error: unknown): unknown {
    if (isUniqueViolation(error) || violatedConstraint(error, ['rooms_name_unique'])) {
      return conflict('ROOM_NAME_TAKEN', 'Une salle porte déjà ce nom dans ce bâtiment.');
    }
    return error;
  }
}
