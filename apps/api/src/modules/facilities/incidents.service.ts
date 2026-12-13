import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import {
  INCIDENT_PRIORITY_LABELS,
  INCIDENT_STATUS_LABELS,
  type IncidentDto,
  type IncidentInput,
  type IncidentListQuery,
  type IncidentUpdateInput,
  type PaginatedResult,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { DomainEventsService } from '../../core/events/domain-events.service';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { EquipmentService } from './equipment.service';
import {
  FacilitiesAudit as A,
  FacilitiesEvents as E,
  FacilitiesPermissions as P,
} from './facilities.permissions';
import { equipmentLabel, fullName, incidentDto, roomLabel } from './facilities.mappers';
import { FacilitiesRepository } from './facilities.repository';

const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/** Charge utile de `facilities.incident_reported` (abonné : module 16, aux responsables). */
export interface IncidentReportedPayload {
  incidentId: string;
  reporterId: string;
  reporterName: string;
  title: string;
  place: string;
  priority: string;
}

/** Charge utile de `facilities.incident_closed` (abonné : module 16, au déclarant). */
export interface IncidentClosedPayload {
  incidentId: string;
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  title: string;
  outcome: 'resolved' | 'rejected';
  resolution: string;
}

const manager = () => currentContext().permissions?.has(P.manage) ?? false;

/**
 * Incidents (module 23b) : tout membre du personnel signale un problème de salle ou de matériel (photo
 * facultative) et suit ses signalements ; la logistique les traite et le déclarant est prévenu de l'issue.
 */
@Injectable()
export class IncidentsService {
  constructor(
    private readonly repository: FacilitiesRepository,
    private readonly equipment: EquipmentService,
    private readonly storage: StorageService,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  private async dtos(rows: Awaited<ReturnType<FacilitiesRepository['listIncidents']>>[0]) {
    const ids = [...new Set(rows.map((r) => r.resolvedById).filter((v): v is string => !!v))];
    const names = new Map((await this.repository.userNames(ids)).map((u) => [u.id, fullName(u)]));
    const me = currentUserId();
    return rows.map((r) => incidentDto(r, me, names));
  }

  /** Tous les incidents (logistique) ou seulement les siens (`mine`). */
  async list(query: IncidentListQuery, mine: boolean): Promise<PaginatedResult<IncidentDto>> {
    const where: Prisma.IncidentWhereInput = {
      ...(mine ? { reportedById: currentUserId() ?? '' } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.state === 'open' ? { status: { in: ['open', 'in_progress'] } } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
              { room: { name: { contains: query.q, mode: 'insensitive' } } },
              { equipment: { inventoryNumber: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.listIncidents(where, skip, take);
    return paginated(await this.dtos(rows), total, query);
  }

  /** Lecture : la logistique, ou la personne qui a signalé (sinon 404). */
  private async readable(id: string) {
    const row = await this.repository.findIncident(id);
    if (!row || !(manager() || row.reportedById === currentUserId())) {
      throw notFound('Incident introuvable.');
    }
    return row;
  }

  async get(id: string): Promise<IncidentDto> {
    const [dto] = await this.dtos([await this.readable(id)]);
    return dto!;
  }

  async report(input: IncidentInput, upload: UploadedImage | undefined): Promise<IncidentDto> {
    const reporterId = currentUserId();
    if (!reporterId) throw notFound('Compte introuvable.');
    const equipment = input.equipmentId
      ? await this.repository.findEquipment(input.equipmentId)
      : null;
    if (input.equipmentId && !equipment) throw notFound('Matériel introuvable.');
    const room = input.roomId
      ? await this.repository.findRoom(input.roomId)
      : equipment?.roomId
        ? await this.repository.findRoom(equipment.roomId)
        : null;
    if (input.roomId && !room) throw notFound('Salle introuvable.');
    const campusId = room?.campusId ?? equipment?.campusId ?? input.campusId ?? null;
    if (campusId && !(await this.repository.findCampus(campusId)))
      throw notFound('Campus introuvable.');
    const file = upload
      ? await this.storage.saveDocument(upload, {
          purpose: 'incident_photo',
          formats: ['jpeg', 'png', 'webp', 'pdf'],
          maxBytes: PHOTO_MAX_BYTES,
        })
      : null;
    const reporter = (await this.repository.userNames([reporterId]))[0];
    const place =
      [equipmentLabel(equipment), roomLabel(room)].filter(Boolean).join(' · ') || 'Campus';

    const id = await this.repository.tx(async (tx) => {
      const incident = await this.repository.createIncident(tx, {
        institutionId: currentInstitutionId(),
        title: input.title,
        description: input.description,
        priority: input.priority,
        campusId,
        roomId: room?.id ?? null,
        equipmentId: equipment?.id ?? null,
        fileId: file?.id ?? null,
        reportedById: reporterId,
      });
      if (equipment) {
        await this.equipment.record(
          tx,
          equipment.id,
          'incident',
          `Incident signalé par ${reporter ? fullName(reporter) : 'un membre du personnel'} : ${input.title}.`,
        );
      }
      const payload: IncidentReportedPayload = {
        incidentId: incident.id,
        reporterId,
        reporterName: reporter ? fullName(reporter) : '',
        title: input.title,
        place,
        priority: INCIDENT_PRIORITY_LABELS[input.priority],
      };
      await this.events.publish(tx, E.incidentReported, payload);
      return incident.id;
    });
    await this.audit.log({
      action: A.incidentReported,
      entity: 'incident',
      entityId: id,
      after: input,
    });
    return this.get(id);
  }

  async update(id: string, input: IncidentUpdateInput): Promise<IncidentDto> {
    const before = await this.readable(id);
    if (before.status === 'resolved' || before.status === 'rejected') {
      throw conflict(
        'INCIDENT_CLOSED',
        `Cet incident est déjà « ${INCIDENT_STATUS_LABELS[before.status].toLowerCase()} ».`,
      );
    }
    const closing = input.status === 'resolved' || input.status === 'rejected';
    await this.repository.tx(async (tx) => {
      const current = await this.repository.findIncident(id, tx);
      if (current?.status === 'resolved' || current?.status === 'rejected') {
        throw conflict('INCIDENT_CLOSED', 'Cet incident vient d’être clôturé.');
      }
      await this.repository.updateIncident(tx, id, {
        status: input.status,
        ...(input.priority ? { priority: input.priority } : {}),
        ...(closing
          ? { resolvedAt: new Date(), resolvedById: currentUserId(), resolution: input.resolution }
          : {}),
      });
      if (closing) {
        if (before.equipmentId) {
          await this.equipment.record(
            tx,
            before.equipmentId,
            'incident',
            `Incident ${INCIDENT_STATUS_LABELS[input.status].toLowerCase()} : ${before.title} — ${input.resolution}`,
          );
        }
        const payload: IncidentClosedPayload = {
          incidentId: id,
          userId: before.reportedById,
          firstName: before.reportedBy.firstName,
          lastName: before.reportedBy.lastName,
          email: before.reportedBy.email,
          title: before.title,
          outcome: input.status as 'resolved' | 'rejected',
          resolution: input.resolution!,
        };
        await this.events.publish(tx, E.incidentClosed, payload);
      }
    });
    await this.audit.log({
      action: A.incidentUpdated,
      entity: 'incident',
      entityId: id,
      before: { status: before.status, priority: before.priority },
      after: input,
    });
    return this.get(id);
  }

  async file(id: string): Promise<StoredFileContent> {
    const row = await this.readable(id);
    if (!row.fileId) throw notFound('Photo introuvable.');
    const file = await this.storage.read(row.fileId);
    if (!file) throw notFound('Photo introuvable.');
    return file;
  }
}
