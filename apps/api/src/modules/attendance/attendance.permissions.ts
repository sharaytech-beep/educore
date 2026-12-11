/**
 * Permissions du module 11 (catalogue : packages/permissions, PERMISSIONS.md §3.9). L'appel est réservé à
 * l'enseignant affecté (policy du module 09) ; la saisie de surveillance et les corrections après verrouillage
 * relèvent de `attendance.record.correct` (D-43).
 */
export const AttendancePermissions = {
  read: 'attendance.record.read',
  take: 'attendance.record.take',
  correct: 'attendance.record.correct',
  submit: 'attendance.justification.submit',
  review: 'attendance.justification.review',
  thresholds: 'attendance.threshold.manage',
} as const;

/** Actions du module 11 écrites dans le journal d'audit. */
export const AttendanceAudit = {
  taken: 'attendance.attendance.taken',
  corrected: 'attendance.record.corrected',
  qrOpened: 'attendance.attendance.updated',
  justificationSubmitted: 'attendance.justification.submitted',
  justificationApproved: 'attendance.justification.approved',
  justificationRejected: 'attendance.justification.rejected',
  settingsUpdated: 'attendance.settings.updated',
  thresholdCreated: 'attendance.threshold.created',
  thresholdUpdated: 'attendance.threshold.updated',
  thresholdDeleted: 'attendance.threshold.deleted',
} as const;

/** Événements métier émis (notifications du module 16, dossier étudiant). */
export const AttendanceEvents = {
  taken: 'attendance.taken',
  thresholdReached: 'attendance.threshold_reached',
  justificationReviewed: 'attendance.justification_reviewed',
} as const;
