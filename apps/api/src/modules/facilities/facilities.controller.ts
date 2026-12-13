import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import {
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_CONDITION_LABELS,
  EQUIPMENT_STATUS_LABELS,
  equipmentListQuerySchema,
  equipmentSchema,
  equipmentStatusSchema,
  incidentListQuerySchema,
  incidentSchema,
  incidentUpdateSchema,
  maintenanceCompletionSchema,
  maintenanceJobSchema,
  maintenanceListQuerySchema,
  uuidSchema,
  type EquipmentInput,
  type EquipmentListQuery,
  type EquipmentStatusInput,
  type IncidentInput,
  type IncidentListQuery,
  type IncidentUpdateInput,
  type MaintenanceCompletionInput,
  type MaintenanceJobInput,
  type MaintenanceListQuery,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import { currentContext } from '../../core/context/request-context';
import { MAX_EXPORT_ROWS, sendXlsx } from '../../core/export/xlsx';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { EquipmentService } from './equipment.service';
import { FacilitiesPermissions as P } from './facilities.permissions';
import { IncidentsService } from './incidents.service';
import { MaintenanceService } from './maintenance.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const roomPipe = new ZodValidationPipe(z.object({ roomId: uuidSchema }));
const fr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : null);

/** Inventaire, maintenance et choix des formulaires (module 23b). */
@Controller('facilities')
export class FacilitiesController {
  constructor(
    private readonly equipment: EquipmentService,
    private readonly maintenance: MaintenanceService,
  ) {}

  @RequirePermission(P.report)
  @Get('options')
  options() {
    return this.equipment.options(currentContext().permissions?.has(P.manage) ?? false);
  }

  @RequirePermission(P.report)
  @Get('equipment-lookup')
  lookup(@Query(roomPipe) query: { roomId: string }) {
    return this.equipment.inRoom(query.roomId);
  }

  @RequirePermission(P.manage)
  @Get('overview')
  overview() {
    return this.equipment.overview();
  }

  @RequirePermission(P.manage)
  @Get('equipment')
  list(@Query(new ZodValidationPipe(equipmentListQuerySchema)) query: EquipmentListQuery) {
    return this.equipment.list(query);
  }

  @RequirePermission(P.manage)
  @Get('equipment/export')
  async export(
    @Query(new ZodValidationPipe(equipmentListQuerySchema)) query: EquipmentListQuery,
    @Res() res: Response,
  ): Promise<void> {
    const { data } = await this.equipment.list({ ...query, page: 1, pageSize: MAX_EXPORT_ROWS });
    await sendXlsx(
      res,
      'inventaire',
      'Inventaire',
      [
        { header: 'N° d’inventaire', width: 16, value: (e) => e.inventoryNumber },
        { header: 'Désignation', width: 30, value: (e) => e.name },
        { header: 'Catégorie', width: 20, value: (e) => EQUIPMENT_CATEGORY_LABELS[e.category] },
        { header: 'Marque', width: 16, value: (e) => e.brand },
        { header: 'Modèle', width: 16, value: (e) => e.model },
        { header: 'N° de série', width: 20, value: (e) => e.serialNumber },
        { header: 'Campus', width: 20, value: (e) => e.campusName },
        { header: 'Bâtiment', width: 18, value: (e) => e.buildingName },
        { header: 'Salle', width: 18, value: (e) => e.roomName },
        { header: 'Attribué à', width: 24, value: (e) => e.assignedUserName },
        { header: 'Statut', width: 14, value: (e) => EQUIPMENT_STATUS_LABELS[e.status] },
        { header: 'État', width: 10, value: (e) => EQUIPMENT_CONDITION_LABELS[e.condition] },
        { header: 'Fin de garantie', width: 14, value: (e) => fr(e.warrantyEndsOn) },
      ],
      data,
    );
  }

  @RequirePermission(P.manage)
  @Post('equipment')
  create(@Body(new ZodValidationPipe(equipmentSchema)) body: EquipmentInput) {
    return this.equipment.create(body);
  }

  @RequirePermission(P.manage)
  @Get('equipment/:id')
  get(@Param('id', idPipe) id: string) {
    return this.equipment.get(id);
  }

  @RequirePermission(P.manage)
  @Put('equipment/:id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(equipmentSchema)) body: EquipmentInput,
  ) {
    return this.equipment.update(id, body);
  }

  @RequirePermission(P.manage)
  @Post('equipment/:id/status')
  @HttpCode(HttpStatus.OK)
  status(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(equipmentStatusSchema)) body: EquipmentStatusInput,
  ) {
    return this.equipment.changeStatus(id, body);
  }

  @RequirePermission(P.manage)
  @Get('maintenance')
  jobs(@Query(new ZodValidationPipe(maintenanceListQuerySchema)) query: MaintenanceListQuery) {
    return this.maintenance.list(query);
  }

  @RequirePermission(P.manage)
  @Post('maintenance')
  plan(@Body(new ZodValidationPipe(maintenanceJobSchema)) body: MaintenanceJobInput) {
    return this.maintenance.plan(body);
  }

  @RequirePermission(P.manage)
  @Post('maintenance/:id/close')
  @HttpCode(HttpStatus.OK)
  close(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(maintenanceCompletionSchema)) body: MaintenanceCompletionInput,
  ) {
    return this.maintenance.close(id, body);
  }
}

/** Incidents : signalement par le personnel, traitement par la logistique (module 23b). */
@Controller('facilities/incidents')
export class IncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  @RequirePermission(P.manage)
  @Get()
  list(@Query(new ZodValidationPipe(incidentListQuerySchema)) query: IncidentListQuery) {
    return this.incidents.list(query, false);
  }

  @RequirePermission(P.report)
  @Get('mine')
  mine(@Query(new ZodValidationPipe(incidentListQuerySchema)) query: IncidentListQuery) {
    return this.incidents.list(query, true);
  }

  @RequirePermission(P.report)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 12 * 1024 * 1024, files: 1, fields: 10 } }),
  )
  report(
    @Body(new ZodValidationPipe(incidentSchema)) body: IncidentInput,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.incidents.report(body, file);
  }

  @RequirePermission(P.report)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.incidents.get(id);
  }

  @RequirePermission(P.manage)
  @Put(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(incidentUpdateSchema)) body: IncidentUpdateInput,
  ) {
    return this.incidents.update(id, body);
  }

  @RequirePermission(P.report)
  @Get(':id/file')
  async file(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.incidents.file(id), 'no-store');
  }
}
