import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import {
  MAINTENANCE_KIND_LABELS,
  type MaintenanceCompletionInput,
  type MaintenanceJobDto,
  type MaintenanceJobInput,
  type MaintenanceListQuery,
  type PaginatedResult,
} from '@educore/validation';
import { formatFcfa } from '@educore/shared';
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
import { EquipmentService } from './equipment.service';
import { FacilitiesAudit as A } from './facilities.permissions';
import { jobDto } from './facilities.mappers';
import { FacilitiesRepository } from './facilities.repository';

const fr = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Maintenance (module 23b) : interventions préventives ou correctives sur un matériel ou une salle, planifiées puis
 * réalisées (compte rendu, coût en FCFA) ou annulées. Une intervention corrective met le matériel « en réparation »,
 * sa réalisation le remet en service (ou hors service) ; tout est écrit dans l'historique du matériel.
 */
@Injectable()
export class MaintenanceService {
  constructor(
    private readonly repository: FacilitiesRepository,
    private readonly equipment: EquipmentService,
    private readonly audit: AuditService,
  ) {}

  async list(query: MaintenanceListQuery): Promise<PaginatedResult<MaintenanceJobDto>> {
    const today = todayIso();
    const where: Prisma.MaintenanceJobWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.equipmentId ? { equipmentId: query.equipmentId } : {}),
      ...(query.overdue === 'true'
        ? { status: 'planned', scheduledOn: { lt: fromIsoDate(today) } }
        : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { provider: { contains: query.q, mode: 'insensitive' } },
              { equipment: { inventoryNumber: { contains: query.q, mode: 'insensitive' } } },
              { equipment: { name: { contains: query.q, mode: 'insensitive' } } },
              { room: { name: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.listJobs(where, skip, take);
    return paginated(
      rows.map((j) => jobDto(j, today)),
      total,
      query,
    );
  }

  private async one(id: string): Promise<MaintenanceJobDto> {
    const job = await this.repository.findJob(id);
    if (!job) throw notFound('Intervention introuvable.');
    return jobDto(job, todayIso());
  }

  async plan(input: MaintenanceJobInput): Promise<MaintenanceJobDto> {
    const equipment = input.equipmentId
      ? await this.repository.findEquipment(input.equipmentId)
      : null;
    if (input.equipmentId && !equipment) throw notFound('Matériel introuvable.');
    if (equipment?.status === 'disposed') {
      throw conflict(
        'EQUIPMENT_DISPOSED',
        'Ce matériel est réformé : plus d’intervention possible.',
      );
    }
    if (input.roomId && !(await this.repository.findRoom(input.roomId)))
      throw notFound('Salle introuvable.');
    if (input.incidentId && !(await this.repository.findIncident(input.incidentId))) {
      throw notFound('Incident introuvable.');
    }
    const id = await this.repository.tx(async (tx) => {
      const job = await this.repository.createJob(tx, {
        institutionId: currentInstitutionId(),
        equipmentId: input.equipmentId ?? null,
        roomId: input.roomId ?? equipment?.roomId ?? null,
        incidentId: input.incidentId ?? null,
        kind: input.kind,
        title: input.title,
        scheduledOn: fromIsoDate(input.scheduledOn),
        provider: input.provider ?? null,
        cost: input.cost ?? null,
        report: input.report ?? null,
        createdById: currentUserId(),
        updatedById: currentUserId(),
      });
      if (equipment) {
        const repair = input.kind === 'corrective' && equipment.status === 'in_service';
        if (repair) {
          await this.repository.updateEquipment(tx, equipment.id, {
            status: 'in_repair',
            updatedById: currentUserId(),
          });
        }
        await this.equipment.record(
          tx,
          equipment.id,
          'maintenance',
          `Maintenance ${MAINTENANCE_KIND_LABELS[input.kind].toLowerCase()} planifiée le ${fr(input.scheduledOn)} : ${input.title}${repair ? ' (mis en réparation)' : ''}.`,
        );
      }
      if (input.incidentId) {
        await this.repository.updateIncident(tx, input.incidentId, { status: 'in_progress' });
      }
      return job.id;
    });
    await this.audit.log({
      action: A.maintenancePlanned,
      entity: 'maintenance_job',
      entityId: id,
      after: input,
    });
    return this.one(id);
  }

  async close(id: string, input: MaintenanceCompletionInput): Promise<MaintenanceJobDto> {
    const job = await this.repository.findJob(id);
    if (!job) throw notFound('Intervention introuvable.');
    if (job.status !== 'planned') {
      throw conflict('MAINTENANCE_CLOSED', 'Cette intervention est déjà clôturée.');
    }
    const equipment = job.equipmentId ? await this.repository.findEquipment(job.equipmentId) : null;
    await this.repository.tx(async (tx) => {
      await this.repository.updateJob(tx, id, {
        status: input.status,
        completedOn: input.status === 'done' ? fromIsoDate(input.completedOn!) : null,
        report: input.report ?? job.report,
        cost: input.cost ?? job.cost,
        updatedById: currentUserId(),
      });
      if (equipment && equipment.status !== 'disposed') {
        const next =
          input.status === 'done'
            ? (input.equipmentStatus ?? 'in_service')
            : equipment.status === 'in_repair'
              ? 'in_service'
              : equipment.status;
        if (next !== equipment.status) {
          await this.repository.updateEquipment(tx, equipment.id, {
            status: next,
            updatedById: currentUserId(),
          });
        }
        const cost = input.cost ?? job.cost;
        await this.equipment.record(
          tx,
          equipment.id,
          'maintenance',
          input.status === 'done'
            ? `Intervention réalisée le ${fr(input.completedOn!)} : ${job.title}${cost ? ` (${formatFcfa(cost)})` : ''}${input.report ? ` — ${input.report.replace(/[.\s]+$/, '')}` : ''}.`
            : `Intervention annulée : ${job.title}.`,
        );
      }
    });
    await this.audit.log({
      action: A.maintenanceClosed,
      entity: 'maintenance_job',
      entityId: id,
      before: { status: job.status },
      after: input,
    });
    return this.one(id);
  }
}
