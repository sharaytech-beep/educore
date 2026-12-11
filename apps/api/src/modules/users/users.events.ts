/** Événements du module 03, écrits dans le journal d'audit (action = nom de l'événement). */
export const UsersEvents = {
  userUpdated: 'users.user.updated',
  userDeactivated: 'users.user.deactivated',
  userActivated: 'users.user.activated',
  sessionRevoked: 'users.session.revoked',
  roleAssigned: 'roles.assignment.granted',
  roleRemoved: 'roles.assignment.revoked',
  roleCreated: 'roles.role.created',
  roleUpdated: 'roles.role.updated',
  rolePermissionsUpdated: 'roles.role.permissions_updated',
  roleDeleted: 'roles.role.deleted',
  invitationResent: 'users.invitation.resent',
  invitationRevoked: 'users.invitation.revoked',
} as const;
