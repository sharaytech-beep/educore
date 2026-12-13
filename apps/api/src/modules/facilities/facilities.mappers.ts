import type { EquipmentRowDto, IncidentDto, MaintenanceJobDto } from '@educore/validation';
import { toIsoDate } from '../../core/common';
import type { FacilitiesRepository } from './facilities.repository';

type EquipmentRow = NonNullable<Awaited<ReturnType<FacilitiesRepository['findEquipment']>>>;
type JobRow = NonNullable<Awaited<ReturnType<FacilitiesRepository['findJob']>>>;
type IncidentRow = NonNullable<Awaited<ReturnType<FacilitiesRepository['findIncident']>>>;

const fullName = (u: { firstName: string; lastName: string; email: string }) =>
  `${u.firstName} ${u.lastName}`.trim() || u.email;

export const iso = (d: Date | null | undefined) => (d ? toIsoDate(d) : null);

export function equipmentLabel(e: { inventoryNumber: string; name: string } | null): string | null {
  return e ? `${e.inventoryNumber} · ${e.name}` : null;
}

export function roomLabel(r: { name: string; building: string | null } | null): string | null {
  return r ? (r.building ? `${r.name} · ${r.building}` : r.name) : null;
}

export function equipmentRowDto(e: EquipmentRow): EquipmentRowDto {
  return {
    id: e.id,
    inventoryNumber: e.inventoryNumber,
    name: e.name,
    category: e.category,
    brand: e.brand,
    model: e.model,
    serialNumber: e.serialNumber,
    campusId: e.campusId,
    campusName: e.campus.name,
    roomId: e.roomId,
    roomName: e.room?.name ?? null,
    buildingName: e.room?.building ?? null,
    assignedUserId: e.assignedUserId,
    assignedUserName: e.assignedUser ? fullName(e.assignedUser) : null,
    status: e.status,
    condition: e.condition,
    warrantyEndsOn: iso(e.warrantyEndsOn),
    openIncidents: e._count.incidents,
  };
}

export function jobDto(j: JobRow, today: string): MaintenanceJobDto {
  const scheduledOn = toIsoDate(j.scheduledOn);
  return {
    id: j.id,
    kind: j.kind,
    status: j.status,
    title: j.title,
    scheduledOn,
    completedOn: iso(j.completedOn),
    provider: j.provider,
    cost: j.cost,
    report: j.report,
    equipmentId: j.equipmentId,
    equipmentLabel: equipmentLabel(j.equipment),
    roomId: j.roomId,
    roomName: j.room?.name ?? null,
    incidentId: j.incidentId,
    overdue: j.status === 'planned' && scheduledOn < today,
  };
}

export function incidentDto(
  i: IncidentRow,
  me: string | null,
  names: Map<string, string>,
): IncidentDto {
  return {
    id: i.id,
    title: i.title,
    description: i.description,
    priority: i.priority,
    status: i.status,
    campusName: i.campus?.name ?? null,
    roomId: i.roomId,
    roomName: roomLabel(i.room),
    equipmentId: i.equipmentId,
    equipmentLabel: equipmentLabel(i.equipment),
    hasFile: !!i.fileId,
    reportedBy: fullName(i.reportedBy),
    reportedByMe: !!me && i.reportedById === me,
    resolution: i.resolution,
    resolvedAt: i.resolvedAt?.toISOString() ?? null,
    resolvedBy: i.resolvedById ? (names.get(i.resolvedById) ?? null) : null,
    createdAt: i.createdAt.toISOString(),
  };
}

export { fullName };
