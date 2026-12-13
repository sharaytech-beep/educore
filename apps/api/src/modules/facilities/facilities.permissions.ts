/**
 * Permissions du module Infrastructures (23b, catalogue : packages/permissions, PERMISSIONS.md).
 * La gestion (inventaire, maintenance, traitement des incidents) est réservée ; le signalement est ouvert au personnel.
 */
export const FacilitiesPermissions = {
  manage: 'facilities.equipment.manage',
  report: 'facilities.incident.report',
} as const;

export const FacilitiesAudit = {
  equipmentCreated: 'facilities.equipment.created',
  equipmentUpdated: 'facilities.equipment.updated',
  equipmentStatusChanged: 'facilities.equipment.status_changed',
  maintenancePlanned: 'facilities.maintenance.planned',
  maintenanceClosed: 'facilities.maintenance.closed',
  incidentReported: 'facilities.incident.reported',
  incidentUpdated: 'facilities.incident.updated',
} as const;

/** Événements métier émis (notifications du module 16). */
export const FacilitiesEvents = {
  incidentReported: 'facilities.incident_reported',
  incidentClosed: 'facilities.incident_closed',
} as const;
