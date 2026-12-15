/**
 * Permissions du module 13 (catalogue : packages/permissions, PERMISSIONS.md §3.10). Chaque étape a sa
 * permission : préparation jusqu'à la décision (`manage`), validation officielle (`validate`), publication
 * (`publish`), réouverture exceptionnelle (`reopen`, motif et audit).
 */
export const DeliberationsPermissions = {
  read: 'deliberations.deliberation.read',
  manage: 'deliberations.deliberation.manage',
  validate: 'deliberations.decision.validate',
  publish: 'deliberations.results.publish',
  reopen: 'deliberations.deliberation.reopen',
  /** « Refaire » les documents émis d'une délibération (révocation, D-103). */
  revokeDocuments: 'documents.document.revoke',
  /** Import d'une promotion depuis l'Excel de l'établissement (historique). */
  historyImport: 'deliberations.history.import',
  /** Résultats publiés et bulletin de l'étudiant (fiche, espace étudiant) : lecture des notes. */
  studentRead: 'grades.grade.read',
} as const;

/** Actions du module 13 écrites dans le journal d'audit. */
export const DeliberationsAudit = {
  created: 'deliberations.deliberation.created',
  deleted: 'deliberations.deliberation.deleted',
  advanced: 'deliberations.deliberation.advanced',
  steppedBack: 'deliberations.deliberation.stepped_back',
  computed: 'deliberations.deliberation.computed',
  juryUpdated: 'deliberations.deliberation_jury.updated',
  decided: 'deliberations.deliberation_result.decided',
  validated: 'deliberations.deliberation.validated',
  published: 'deliberations.results.published',
  reopened: 'deliberations.deliberation.reopened',
  settingsUpdated: 'deliberations.deliberation_settings.updated',
  promotionExported: 'deliberations.promotion.exported',
  documentsIssued: 'deliberations.deliberation.issued',
} as const;

/** Événements métier émis (portails du module 17, notifications du module 16, réinscriptions). */
export const DeliberationsEvents = {
  validated: 'deliberations.validated',
  published: 'results.published',
  reopened: 'deliberations.reopened',
} as const;
