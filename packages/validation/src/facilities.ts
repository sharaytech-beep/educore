import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

// ─── Module 23b — Infrastructures et équipements (PRD module 13) ──────────────

const text = (max: number) => z.string().trim().min(1, 'Champ obligatoire.').max(max);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();
const optionalId = uuidSchema.nullable().optional();
/** Montant en FCFA entiers (jamais de décimales). */
const fcfa = z
  .number({ error: 'Montant invalide.' })
  .int('Montant en FCFA entiers, sans décimales.')
  .min(0, 'Montant invalide.')
  .max(10_000_000_000);

export const EQUIPMENT_CATEGORIES = [
  'computer',
  'projector',
  'audiovisual',
  'network',
  'furniture',
  'medical',
  'lab',
  'vehicle',
  'other',
] as const;
export type EquipmentCategoryKey = (typeof EQUIPMENT_CATEGORIES)[number];
export const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentCategoryKey, string> = {
  computer: 'Informatique',
  projector: 'Vidéoprojecteur',
  audiovisual: 'Audiovisuel',
  network: 'Réseau',
  furniture: 'Mobilier',
  medical: 'Matériel médical',
  lab: 'Équipement de laboratoire',
  vehicle: 'Véhicule',
  other: 'Autre',
};

export const EQUIPMENT_STATUSES = [
  'in_service',
  'in_repair',
  'out_of_service',
  'disposed',
] as const;
export type EquipmentStatusKey = (typeof EQUIPMENT_STATUSES)[number];
export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatusKey, string> = {
  in_service: 'En service',
  in_repair: 'En réparation',
  out_of_service: 'Hors service',
  disposed: 'Réformé',
};

export const EQUIPMENT_CONDITIONS = ['new', 'good', 'fair', 'poor'] as const;
export type EquipmentConditionKey = (typeof EQUIPMENT_CONDITIONS)[number];
export const EQUIPMENT_CONDITION_LABELS: Record<EquipmentConditionKey, string> = {
  new: 'Neuf',
  good: 'Bon',
  fair: 'Usé',
  poor: 'Mauvais',
};

export const MAINTENANCE_KINDS = ['preventive', 'corrective'] as const;
export type MaintenanceKindKey = (typeof MAINTENANCE_KINDS)[number];
export const MAINTENANCE_KIND_LABELS: Record<MaintenanceKindKey, string> = {
  preventive: 'Préventive',
  corrective: 'Corrective',
};

export const MAINTENANCE_STATUSES = ['planned', 'done', 'cancelled'] as const;
export type MaintenanceStatusKey = (typeof MAINTENANCE_STATUSES)[number];
export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatusKey, string> = {
  planned: 'Planifiée',
  done: 'Réalisée',
  cancelled: 'Annulée',
};

export const INCIDENT_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type IncidentPriorityKey = (typeof INCIDENT_PRIORITIES)[number];
export const INCIDENT_PRIORITY_LABELS: Record<IncidentPriorityKey, string> = {
  low: 'Faible',
  normal: 'Normale',
  high: 'Haute',
  urgent: 'Urgente',
};

export const INCIDENT_STATUSES = ['open', 'in_progress', 'resolved', 'rejected'] as const;
export type IncidentStatusKey = (typeof INCIDENT_STATUSES)[number];
export const INCIDENT_STATUS_LABELS: Record<IncidentStatusKey, string> = {
  open: 'Ouvert',
  in_progress: 'En cours',
  resolved: 'Résolu',
  rejected: 'Sans suite',
};

// ─── Équipements ───

export const equipmentSchema = z
  .object({
    name: text(150),
    category: z.enum(EQUIPMENT_CATEGORIES, { error: 'Catégorie inconnue.' }),
    brand: optional(80),
    model: optional(80),
    serialNumber: optional(80),
    campusId: uuidSchema,
    roomId: optionalId,
    assignedUserId: optionalId,
    condition: z.enum(EQUIPMENT_CONDITIONS).default('good'),
    purchasedOn: isoDateSchema.nullable().optional(),
    purchaseCost: fcfa.nullable().optional(),
    supplier: optional(120),
    warrantyEndsOn: isoDateSchema.nullable().optional(),
    notes: optional(2000),
  })
  .refine((v) => !v.purchasedOn || !v.warrantyEndsOn || v.warrantyEndsOn >= v.purchasedOn, {
    path: ['warrantyEndsOn'],
    message: 'La garantie doit finir après l’achat.',
  });
export type EquipmentInput = z.infer<typeof equipmentSchema>;

/** Changement d'état : la réforme exige une date et un motif (le matériel reste dans l'historique). */
export const equipmentStatusSchema = z
  .object({
    status: z.enum(EQUIPMENT_STATUSES),
    condition: z.enum(EQUIPMENT_CONDITIONS).optional(),
    date: isoDateSchema.optional(),
    note: optional(500),
  })
  .refine((v) => v.status !== 'disposed' || (!!v.date && !!v.note && v.note.length >= 5), {
    path: ['note'],
    message: 'Date et motif (5 caractères au moins) obligatoires pour réformer un matériel.',
  });
export type EquipmentStatusInput = z.infer<typeof equipmentStatusSchema>;

export const equipmentListQuerySchema = listQuerySchema.extend({
  status: z.enum(EQUIPMENT_STATUSES).optional(),
  category: z.enum(EQUIPMENT_CATEGORIES).optional(),
  campusId: uuidSchema.optional(),
  roomId: uuidSchema.optional(),
  /** `true` : seulement le matériel dont la garantie finit dans les 60 jours. */
  warrantyEnding: z.enum(['true', 'false']).optional(),
});
export type EquipmentListQuery = z.infer<typeof equipmentListQuerySchema>;

export interface EquipmentRowDto {
  id: string;
  inventoryNumber: string;
  name: string;
  category: EquipmentCategoryKey;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  campusId: string;
  campusName: string;
  roomId: string | null;
  roomName: string | null;
  buildingName: string | null;
  assignedUserId: string | null;
  assignedUserName: string | null;
  status: EquipmentStatusKey;
  condition: EquipmentConditionKey;
  warrantyEndsOn: string | null;
  openIncidents: number;
}

export interface EquipmentEventDto {
  id: string;
  kind: string;
  summary: string;
  author: string | null;
  createdAt: string;
}

export interface EquipmentDetailDto extends EquipmentRowDto {
  purchasedOn: string | null;
  purchaseCost: number | null;
  supplier: string | null;
  notes: string | null;
  disposedOn: string | null;
  disposalReason: string | null;
  createdAt: string;
  events: EquipmentEventDto[];
  maintenance: MaintenanceJobDto[];
  incidents: IncidentDto[];
}

// ─── Maintenance ───

export const maintenanceJobSchema = z
  .object({
    equipmentId: optionalId,
    roomId: optionalId,
    incidentId: optionalId,
    kind: z.enum(MAINTENANCE_KINDS),
    title: text(150),
    scheduledOn: isoDateSchema,
    provider: optional(120),
    cost: fcfa.nullable().optional(),
    report: optional(2000),
  })
  .refine((v) => !!v.equipmentId || !!v.roomId, {
    path: ['equipmentId'],
    message: 'Choisissez un matériel ou une salle.',
  });
export type MaintenanceJobInput = z.infer<typeof maintenanceJobSchema>;

/** Clôture d'une intervention : réalisée (date, compte rendu, coût) ou annulée. */
export const maintenanceCompletionSchema = z
  .object({
    status: z.enum(['done', 'cancelled']),
    completedOn: isoDateSchema.optional(),
    report: optional(2000),
    cost: fcfa.nullable().optional(),
    /** État du matériel après l'intervention (remis en service par défaut). */
    equipmentStatus: z.enum(['in_service', 'out_of_service']).optional(),
  })
  .refine((v) => v.status !== 'done' || !!v.completedOn, {
    path: ['completedOn'],
    message: 'Date de réalisation obligatoire.',
  });
export type MaintenanceCompletionInput = z.infer<typeof maintenanceCompletionSchema>;

export const maintenanceListQuerySchema = listQuerySchema.extend({
  status: z.enum(MAINTENANCE_STATUSES).optional(),
  equipmentId: uuidSchema.optional(),
  /** `true` : interventions planifiées dont la date est passée. */
  overdue: z.enum(['true', 'false']).optional(),
});
export type MaintenanceListQuery = z.infer<typeof maintenanceListQuerySchema>;

export interface MaintenanceJobDto {
  id: string;
  kind: MaintenanceKindKey;
  status: MaintenanceStatusKey;
  title: string;
  scheduledOn: string;
  completedOn: string | null;
  provider: string | null;
  cost: number | null;
  report: string | null;
  equipmentId: string | null;
  equipmentLabel: string | null;
  roomId: string | null;
  roomName: string | null;
  incidentId: string | null;
  overdue: boolean;
}

// ─── Incidents ───

/** Champs d'un signalement (multipart : la photo éventuelle est le fichier `file`). */
export const incidentSchema = z
  .object({
    title: text(150),
    description: text(2000),
    priority: z.enum(INCIDENT_PRIORITIES).default('normal'),
    campusId: optionalId,
    roomId: optionalId,
    equipmentId: optionalId,
  })
  .refine((v) => !!v.campusId || !!v.roomId || !!v.equipmentId, {
    path: ['roomId'],
    message: 'Indiquez au moins le campus, la salle ou le matériel concerné.',
  });
export type IncidentInput = z.infer<typeof incidentSchema>;

export const incidentUpdateSchema = z
  .object({
    status: z.enum(INCIDENT_STATUSES),
    priority: z.enum(INCIDENT_PRIORITIES).optional(),
    resolution: optional(2000),
  })
  .refine(
    (v) =>
      !['resolved', 'rejected'].includes(v.status) || (!!v.resolution && v.resolution.length >= 5),
    { path: ['resolution'], message: 'Expliquez ce qui a été fait (5 caractères au moins).' },
  );
export type IncidentUpdateInput = z.infer<typeof incidentUpdateSchema>;

export const incidentListQuerySchema = listQuerySchema.extend({
  status: z.enum(INCIDENT_STATUSES).optional(),
  priority: z.enum(INCIDENT_PRIORITIES).optional(),
  /** `open` : ouverts ou en cours. */
  state: z.enum(['open']).optional(),
});
export type IncidentListQuery = z.infer<typeof incidentListQuerySchema>;

export interface IncidentDto {
  id: string;
  title: string;
  description: string;
  priority: IncidentPriorityKey;
  status: IncidentStatusKey;
  campusName: string | null;
  roomId: string | null;
  roomName: string | null;
  equipmentId: string | null;
  equipmentLabel: string | null;
  hasFile: boolean;
  reportedBy: string;
  reportedByMe: boolean;
  resolution: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  createdAt: string;
}

// ─── Tableau de bord et choix des formulaires ───

export interface FacilitiesOverviewDto {
  equipment: { total: number; inService: number; inRepair: number; outOfService: number };
  /** Valeur d'achat du matériel non réformé, en FCFA. */
  inventoryValue: number;
  warrantyEnding: number;
  incidents: { open: number; urgent: number };
  maintenance: { planned: number; overdue: number; costThisYear: number };
  byCategory: Array<{ category: EquipmentCategoryKey; count: number }>;
  buildings: Array<{
    id: string;
    name: string;
    campusName: string;
    floors: number;
    rooms: number;
    equipment: number;
  }>;
}

/** Salles et comptes proposés dans les formulaires (lisibles par la logistique et par les déclarants). */
export interface FacilitiesOptionsDto {
  campuses: Array<{ id: string; name: string }>;
  rooms: Array<{
    id: string;
    name: string;
    campusId: string;
    building: string | null;
    floor: number | null;
  }>;
  accounts: Array<{ id: string; name: string; email: string }>;
}

/** Libellé d'un niveau : « Sous-sol 1 », « Rez-de-chaussée », « 1er étage », « 2e étage ». */
export function floorLabel(floor: number | null | undefined): string {
  if (floor === null || floor === undefined) return '';
  if (floor < 0) return `Sous-sol ${-floor}`;
  if (floor === 0) return 'Rez-de-chaussée';
  return floor === 1 ? '1er étage' : `${floor}e étage`;
}
