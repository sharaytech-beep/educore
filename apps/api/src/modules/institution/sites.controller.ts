import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  archivableListQuerySchema,
  campusSchema,
  departmentListQuerySchema,
  departmentSchema,
  roomListQuerySchema,
  roomSchema,
  selectCampusSchema,
  updateCampusSchema,
  updateDepartmentSchema,
  updateRoomSchema,
  buildingSchema,
  updateBuildingSchema,
  buildingListQuerySchema,
  type BuildingInput,
  type UpdateBuildingInput,
  type BuildingListQuery,
  uuidSchema,
  type ArchivableListQuery,
  type CampusInput,
  type DepartmentInput,
  type DepartmentListQuery,
  type RoomInput,
  type RoomListQuery,
  type SelectCampusInput,
  type UpdateCampusInput,
  type UpdateDepartmentInput,
  type UpdateRoomInput,
} from '@educore/validation';
import { Authenticated, RequirePermission } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { SitesService } from './sites.service';

const idPipe = new ZodValidationPipe(uuidSchema);

/**
 * Lecture : toute personne qui lit les paramètres de l'établissement, ou qui gère la ressource.
 * Les listes servent aussi de choix dans d'autres écrans (salle d'un cours, campus d'un étudiant…) :
 * les modules suivants ajouteront leurs propres routes de lecture si besoin.
 */
@Controller('campuses')
export class CampusesController {
  constructor(private readonly sites: SitesService) {}

  @RequirePermission('institution.settings.read')
  @Get()
  list(@Query(new ZodValidationPipe(archivableListQuerySchema)) query: ArchivableListQuery) {
    return this.sites.listCampuses(query);
  }

  /** Sélecteur du header : ouvert à tout membre de l'établissement (nom et code des campus actifs). */
  @Authenticated()
  @Get('options')
  options() {
    return this.sites.campusOptions();
  }

  /** Mémorise le campus choisi (ou « tous », `null`) dans la session : filtre par défaut des listes. */
  @Authenticated()
  @Post('select')
  @HttpCode(HttpStatus.OK)
  select(@Body(new ZodValidationPipe(selectCampusSchema)) body: SelectCampusInput) {
    return this.sites.selectCampus(body.campusId);
  }

  @RequirePermission('institution.settings.read')
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.sites.getCampus(id);
  }

  @RequirePermission('institution.campus.manage')
  @Post()
  create(@Body(new ZodValidationPipe(campusSchema)) body: CampusInput) {
    return this.sites.createCampus(body);
  }

  @RequirePermission('institution.campus.manage')
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateCampusSchema)) body: UpdateCampusInput,
  ) {
    return this.sites.updateCampus(id, body);
  }

  @RequirePermission('institution.campus.manage')
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.sites.archiveCampus(id, true);
  }

  @RequirePermission('institution.campus.manage')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.sites.archiveCampus(id, false);
  }

  @RequirePermission('institution.campus.manage')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.sites.deleteCampus(id);
  }
}

@Controller('departments')
export class DepartmentsController {
  constructor(private readonly sites: SitesService) {}

  @RequirePermission('institution.settings.read')
  @Get()
  list(@Query(new ZodValidationPipe(departmentListQuerySchema)) query: DepartmentListQuery) {
    return this.sites.listDepartments(query);
  }

  @RequirePermission('institution.settings.read')
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.sites.getDepartment(id);
  }

  @RequirePermission('institution.department.manage')
  @Post()
  create(@Body(new ZodValidationPipe(departmentSchema)) body: DepartmentInput) {
    return this.sites.createDepartment(body);
  }

  @RequirePermission('institution.department.manage')
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateDepartmentSchema)) body: UpdateDepartmentInput,
  ) {
    return this.sites.updateDepartment(id, body);
  }

  @RequirePermission('institution.department.manage')
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.sites.archiveDepartment(id, true);
  }

  @RequirePermission('institution.department.manage')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.sites.archiveDepartment(id, false);
  }

  @RequirePermission('institution.department.manage')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.sites.deleteDepartment(id);
  }
}

@Controller('rooms')
export class RoomsController {
  constructor(private readonly sites: SitesService) {}

  @RequirePermission('institution.settings.read')
  @Get()
  list(@Query(new ZodValidationPipe(roomListQuerySchema)) query: RoomListQuery) {
    return this.sites.listRooms(query);
  }

  @RequirePermission('institution.settings.read')
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.sites.getRoom(id);
  }

  @RequirePermission('institution.room.manage')
  @Post()
  create(@Body(new ZodValidationPipe(roomSchema)) body: RoomInput) {
    return this.sites.createRoom(body);
  }

  @RequirePermission('institution.room.manage')
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateRoomSchema)) body: UpdateRoomInput,
  ) {
    return this.sites.updateRoom(id, body);
  }

  @RequirePermission('institution.room.manage')
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.sites.archiveRoom(id, true);
  }

  @RequirePermission('institution.room.manage')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.sites.archiveRoom(id, false);
  }

  @RequirePermission('institution.room.manage')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.sites.deleteRoom(id);
  }
}

/** Bâtiments des campus (module 23b) : structure campus → bâtiment → étage → salle. */
@Controller('buildings')
export class BuildingsController {
  constructor(private readonly sites: SitesService) {}

  @RequirePermission('institution.settings.read')
  @Get()
  list(@Query(new ZodValidationPipe(buildingListQuerySchema)) query: BuildingListQuery) {
    return this.sites.listBuildings(query);
  }

  @RequirePermission('institution.room.manage')
  @Post()
  create(@Body(new ZodValidationPipe(buildingSchema)) body: BuildingInput) {
    return this.sites.createBuilding(body);
  }

  @RequirePermission('institution.room.manage')
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateBuildingSchema)) body: UpdateBuildingInput,
  ) {
    return this.sites.updateBuilding(id, body);
  }

  @RequirePermission('institution.room.manage')
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.sites.archiveBuilding(id, true);
  }

  @RequirePermission('institution.room.manage')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.sites.archiveBuilding(id, false);
  }

  @RequirePermission('institution.room.manage')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.sites.deleteBuilding(id);
  }
}
