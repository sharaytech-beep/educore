/**
 * Permissions du module 16 (catalogue : packages/permissions, PERMISSIONS.md §3.12). La publication d'annonces est
 * « policy » pour l'enseignant (ses classes) ; la messagerie est « policy » pour l'enseignant, l'étudiant et le
 * tuteur (contacts autorisés, D-73).
 */
export const CommunicationPermissions = {
  templates: 'communication.template.manage',
  announce: 'communication.announcement.publish',
  message: 'communication.message.send',
  deliveries: 'communication.delivery_log.read',
  site: 'communication.site.manage',
} as const;

/** Actions écrites dans le journal d'audit. Le contenu des messages privés n'y figure pas. */
export const CommunicationAudit = {
  templateUpdated: 'communication.template.updated',
  templateReset: 'communication.template.reset',
  settingsUpdated: 'communication.settings.updated',
  announcementPublished: 'communication.announcement.published',
  announcementWithdrawn: 'communication.announcement.withdrawn',
  deliveryRetried: 'communication.delivery.retried',
  siteAnnouncementCreated: 'communication.site_announcement.created',
  siteAnnouncementUpdated: 'communication.site_announcement.updated',
  siteAnnouncementDeleted: 'communication.site_announcement.deleted',
} as const;

/** Nom stable de l'abonné aux événements métier. */
export const COMMUNICATION_CONSUMER = 'communication.notifications';
