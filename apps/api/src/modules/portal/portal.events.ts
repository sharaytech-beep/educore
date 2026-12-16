/** Actions du module 17 écrites dans le journal d'audit. */
export const PortalAudit = {
  settingsUpdated: 'portal.settings.updated',
  materialPublished: 'academics.material.published',
  materialRemoved: 'academics.material.removed',
  submissionSaved: 'academics.submission.saved',
  submissionReviewed: 'academics.submission.reviewed',
} as const;

/** Événements métier du module 17 (notifications du module 16). */
export const PortalEvents = {
  /** Support ou exercice publié pour une classe : { materialId, classId, title, kind, dueAt }. */
  materialPublished: 'academics.material_published',
  /** Rendu commenté par l'enseignant : { materialId, studentId, title }. */
  submissionReviewed: 'academics.submission_reviewed',
} as const;
