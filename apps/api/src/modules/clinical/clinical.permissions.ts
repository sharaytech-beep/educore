/** Permissions du module 20, extension santé (catalogue : packages/permissions, PERMISSIONS.md §3). */
export const ClinicalPermissions = {
  facility: 'health.facility.manage',
  rotation: 'health.rotation.manage',
  declare: 'health.logbook.declare',
  validate: 'health.logbook.validate',
} as const;

export const ClinicalAudit = {
  unitSaved: 'health.care_unit.saved',
  unitRemoved: 'health.care_unit.removed',
  planSaved: 'health.rotation_plan.saved',
  planAssigned: 'health.rotation_plan.assigned',
  planPublished: 'health.rotation_plan.published',
  frameworkSaved: 'health.framework.saved',
  frameworkValidated: 'health.framework.validated',
  entryDeclared: 'health.logbook.declared',
  entryReviewed: 'health.logbook.reviewed',
  competencyEvaluated: 'health.competency.evaluated',
} as const;
