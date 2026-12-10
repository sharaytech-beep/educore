import type { PermissionCode } from '@educore/permissions';

/**
 * Permissions utilisées par le module établissement (déclarées dans PERMISSIONS.md et packages/permissions).
 * Les routes les appliquent avec @RequirePermission ; les routes de lecture courante (logo, années proposées
 * dans le header) sont ouvertes à tout membre de l'établissement (@Authenticated).
 */
export const INSTITUTION_PERMISSIONS = {
  settingsRead: 'institution.settings.read',
  settingsUpdate: 'institution.settings.update',
  campusManage: 'institution.campus.manage',
  departmentManage: 'institution.department.manage',
  roomManage: 'institution.room.manage',
  academicYearManage: 'institution.academic_year.manage',
  academicYearClose: 'institution.academic_year.close',
  signatoryManage: 'institution.signatory.manage',
  numberingManage: 'institution.numbering.manage',
} as const satisfies Record<string, PermissionCode>;
