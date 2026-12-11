/**
 * Permissions du module 10 (catalogue : packages/permissions, PERMISSIONS.md §3.8). La lecture « policy » est limitée
 * par SchedulesScope (enseignant : ses séances et ses classes ; étudiant et parent : leurs classes).
 */
export const SchedulesPermissions = {
  read: 'schedules.schedule.read',
  manage: 'schedules.schedule.manage',
  override: 'schedules.conflict.override',
  complete: 'schedules.session.complete',
} as const;

/** Actions du module 10 écrites dans le journal d'audit. */
export const SchedulesAudit = {
  scheduleCreated: 'schedules.schedule.created',
  scheduleUpdated: 'schedules.schedule.updated',
  scheduleArchived: 'schedules.schedule.archived',
  seriesCreated: 'schedules.series.created',
  seriesEnded: 'schedules.series.ended',
  sessionCreated: 'schedules.schedule_session.created',
  sessionMoved: 'schedules.schedule_session.moved',
  sessionCancelled: 'schedules.schedule_session.cancelled',
  sessionCompleted: 'schedules.schedule_session.completed',
  conflictOverridden: 'schedules.schedule_session.overridden',
  bookingCreated: 'schedules.room_booking.created',
  bookingCancelled: 'schedules.room_booking.cancelled',
} as const;

/** Événements métier émis (notifications du module 16). */
export const SchedulesEvents = {
  changed: 'schedule.changed',
  sessionCompleted: 'schedule.session_completed',
} as const;
