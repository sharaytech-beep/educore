/**
 * Permissions du module 04 (catalogue : packages/permissions, PERMISSIONS.md §3) :
 * academics.structure.read (lecture de toute la structure, simulateur), academics.structure.manage (diplômes,
 * formations, niveaux, spécialités, matières, classes), academics.curriculum.manage (maquettes par année,
 * duplication), academics.grading_rule.manage (règles de calcul). Appliquées par @RequirePermission.
 */
export const AcademicsPermissions = {
  read: 'academics.structure.read',
  manage: 'academics.structure.manage',
  curriculum: 'academics.curriculum.manage',
  gradingRule: 'academics.grading_rule.manage',
} as const;
