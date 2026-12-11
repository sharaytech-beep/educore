/**
 * Permissions du module 07 (catalogue : packages/permissions, PERMISSIONS.md §3). Appliquées par @RequirePermission ;
 * la lecture est en plus limitée par la portée de l'utilisateur (StudentsScope).
 */
export const StudentsPermissions = {
  read: 'students.student.read',
  create: 'students.student.create',
  update: 'students.student.update',
  changeStatus: 'students.status.change',
  enroll: 'students.enrollment.create',
  updateEnrollment: 'students.enrollment.update',
  guardians: 'students.guardian.manage',
  validateDocument: 'students.document.validate',
  import: 'students.import.run',
  export: 'students.export.run',
} as const;
