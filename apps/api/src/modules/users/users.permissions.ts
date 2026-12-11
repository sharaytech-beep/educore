/**
 * Permissions du module 03 (catalogue : packages/permissions, PERMISSIONS.md §3) :
 * users.user.read / invite / update / deactivate, users.session.revoke, roles.role.read / manage,
 * roles.assignment.manage, audit.log.read. Appliquées par @RequirePermission sur chaque route.
 */
export const UsersPermissions = {
  read: 'users.user.read',
  invite: 'users.user.invite',
  update: 'users.user.update',
  deactivate: 'users.user.deactivate',
  revokeSession: 'users.session.revoke',
  roleRead: 'roles.role.read',
  roleManage: 'roles.role.manage',
  assign: 'roles.assignment.manage',
  audit: 'audit.log.read',
} as const;
