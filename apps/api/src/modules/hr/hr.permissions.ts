/**
 * Permissions du module RH (23a, catalogue : packages/permissions, PERMISSIONS.md « Ressources humaines »).
 * Les salaires (contrats, rémunérations) ne sont visibles qu'avec `hr.payroll.manage`.
 */
export const HrPermissions = {
  read: 'hr.employee.read',
  manage: 'hr.employee.manage',
  request: 'hr.leave.request',
  approve: 'hr.leave.approve',
  payroll: 'hr.payroll.manage',
  export: 'hr.payroll.export',
} as const;

/** Actions écrites dans le journal d'audit (les montants des salaires y figurent : journal réservé à la direction). */
export const HrAudit = {
  positionSaved: 'hr.position.saved',
  employeeCreated: 'hr.employee.created',
  employeeUpdated: 'hr.employee.updated',
  employeeStatusChanged: 'hr.employee.status_changed',
  contractSaved: 'hr.contract.saved',
  contractRemoved: 'hr.contract.removed',
  absenceRecorded: 'hr.absence.recorded',
  absenceRemoved: 'hr.absence.removed',
  documentAdded: 'hr.document.added',
  documentRemoved: 'hr.document.removed',
  leaveTypeSaved: 'hr.leave_type.saved',
  holidaySaved: 'hr.holiday.saved',
  holidayRemoved: 'hr.holiday.removed',
  leaveRequested: 'hr.leave.requested',
  leaveDecided: 'hr.leave.decided',
  leaveCancelled: 'hr.leave.cancelled',
  payrollPrepared: 'hr.payroll.prepared',
  payrollItemSaved: 'hr.payroll_item.saved',
  payrollItemRemoved: 'hr.payroll_item.removed',
  payrollClosed: 'hr.payroll.closed',
  payrollExported: 'hr.payroll.exported',
} as const;

/** Événements métier émis (notifications du module 16). */
export const HrEvents = {
  leaveRequested: 'hr.leave.requested',
  leaveDecided: 'hr.leave_decided',
} as const;
