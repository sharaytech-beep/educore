/**
 * Permissions utilisées par le module 17 (catalogue : packages/permissions, PERMISSIONS.md §3). Les supports de cours
 * sont une ressource du module académique (`academics.material.*`) ; les réglages des portails relèvent des
 * paramètres de l'établissement ; la mise à jour de ses coordonnées par l'étudiant, du module 07.
 */
export const PortalPermissions = {
  settingsRead: 'institution.settings.read',
  settingsUpdate: 'institution.settings.update',
  updateSelf: 'students.student.update_self',
  materialRead: 'academics.material.read',
  materialPublish: 'academics.material.publish',
} as const;
