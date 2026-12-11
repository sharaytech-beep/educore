/** Actions du module 07 écrites dans le journal d'audit. */
export const StudentsAudit = {
  created: 'students.student.created',
  createdFromAdmission: 'students.student.created_from_admission',
  updated: 'students.student.updated',
  statusChanged: 'students.status.changed',
  photoChanged: 'students.photo.changed',
  enrolled: 'students.enrollment.created',
  enrollmentUpdated: 'students.enrollment.updated',
  enrollmentCancelled: 'students.enrollment.cancelled',
  bulkReenrolled: 'students.enrollment.bulk_created',
  guardianLinked: 'students.guardian.linked',
  guardianUpdated: 'students.guardian.updated',
  guardianUnlinked: 'students.guardian.unlinked',
  documentAdded: 'students.document.added',
  documentReviewed: 'students.document.reviewed',
  documentRemoved: 'students.document.removed',
  imported: 'students.import.completed',
} as const;

/** Consommateur de l'événement admission.accepted (module 06), pour l'idempotence des livraisons. */
export const ADMISSION_CONSUMER = 'students.create_from_admission';
