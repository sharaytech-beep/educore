/**
 * Permissions du module 06 (catalogue : packages/permissions, PERMISSIONS.md §3). Appliquées par @RequirePermission.
 * Les routes publiques du candidat (/public/admissions/:slug) ne demandent qu'une session : le candidat n'accède
 * qu'à ses propres dossiers.
 */
export const AdmissionsPermissions = {
  campaignRead: 'admissions.campaign.read',
  campaignManage: 'admissions.campaign.manage',
  read: 'admissions.application.read',
  updateStatus: 'admissions.application.update_status',
  review: 'admissions.application.review',
  validateDecision: 'admissions.decision.validate',
  confirmFee: 'admissions.fee.confirm',
  convert: 'admissions.application.convert',
} as const;
