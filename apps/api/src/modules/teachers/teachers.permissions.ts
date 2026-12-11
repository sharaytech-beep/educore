/**
 * Permissions du module 09 (catalogue : packages/permissions, PERMISSIONS.md §3.7). Appliquées par
 * @RequirePermission ; un droit « policy » (enseignant) est en plus limité à son propre profil (TeachersAccess).
 */
export const TeachersPermissions = {
  read: 'teachers.teacher.read',
  manage: 'teachers.teacher.manage',
  contracts: 'teachers.contract.manage',
  assignments: 'teachers.assignment.manage',
  availability: 'teachers.availability.update',
  validateHours: 'teachers.hours.validate',
  payroll: 'teachers.payroll.read',
} as const;

/** Actions du module 09 écrites dans le journal d'audit. */
export const TeachersAudit = {
  created: 'teachers.teacher.created',
  updated: 'teachers.teacher.updated',
  archived: 'teachers.teacher.archived',
  restored: 'teachers.teacher.restored',
  documentAdded: 'teachers.teacher_document.created',
  documentRemoved: 'teachers.teacher_document.removed',
  contractCreated: 'teachers.contract.created',
  contractUpdated: 'teachers.contract.updated',
  contractDeleted: 'teachers.contract.deleted',
  availabilityUpdated: 'teachers.availability.updated',
  unavailabilityCreated: 'teachers.unavailability.created',
  unavailabilityDeleted: 'teachers.unavailability.deleted',
  assignmentCreated: 'teachers.teaching_assignment.created',
  unitResponsibleSet: 'teachers.unit_responsible.updated',
  assignmentUpdated: 'teachers.teaching_assignment.updated',
  assignmentEnded: 'teachers.teaching_assignment.ended',
  hoursDeclared: 'teachers.hours.declared',
  hoursValidated: 'teachers.hours.validated',
  hoursRejected: 'teachers.hours.rejected',
  vacationValidated: 'teachers.vacation.validated',
  vacationPaid: 'teachers.vacation.paid',
  vacationCancelled: 'teachers.vacation.cancelled',
} as const;

/** Événements métier émis (outbox, D-09). */
export const TeachersEvents = {
  assignmentChanged: 'teachers.assignment.changed',
  vacationValidated: 'teachers.vacation.validated',
  vacationPaid: 'teachers.vacation.paid',
  vacationCancelled: 'teachers.vacation.cancelled',
} as const;
