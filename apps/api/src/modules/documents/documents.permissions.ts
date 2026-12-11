/**
 * Permissions du module 08 (catalogue : packages/permissions, PERMISSIONS.md §3). Appliquées par @RequirePermission ;
 * la lecture des documents d'un étudiant est en plus limitée à la portée de l'utilisateur (module 07).
 */
export const DocumentsPermissions = {
  manageTemplates: 'documents.template.manage',
  generate: 'documents.document.generate',
  read: 'documents.document.read',
  revoke: 'documents.document.revoke',
  request: 'documents.request.create',
  approveRequest: 'documents.request.approve',
  cards: 'documents.card.generate',
} as const;

/** Actions du module 08 écrites dans le journal d'audit. */
export const DocumentsAudit = {
  templateUpdated: 'documents.template.updated',
  templateReset: 'documents.template.reset',
  documentIssued: 'documents.document.issued',
  documentRevoked: 'documents.document.revoked',
  cardsIssued: 'documents.card.issued',
  requestCreated: 'documents.request.created',
  requestApproved: 'documents.request.approved',
  requestRejected: 'documents.request.rejected',
  requestCancelled: 'documents.request.cancelled',
} as const;
