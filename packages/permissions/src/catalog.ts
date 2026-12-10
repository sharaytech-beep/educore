/**
 * Catalogue des permissions d'EDUCORE.
 * Nommage : <module>.<ressource>.<action> (CLAUDE.md §6, PERMISSIONS.md).
 * Le catalogue complet est rempli au module 01 ; chaque module y ajoute ses permissions.
 */

export const PERMISSION_CODE_PATTERN = /^[a-z][a-z_]*\.[a-z][a-z_]*\.[a-z][a-z_]*$/;

export type PermissionCode = `${string}.${string}.${string}`;

export function isPermissionCode(value: string): value is PermissionCode {
  return PERMISSION_CODE_PATTERN.test(value);
}

/** Rôles par défaut (PERMISSIONS.md §2). */
export const DEFAULT_ROLES = [
  { code: 'platform_admin', label: 'Super Admin', sensitive: true, platform: true },
  { code: 'institution_admin', label: 'Directeur général', sensitive: true, platform: false },
  { code: 'academic_director', label: 'Directeur des études', sensitive: false, platform: false },
  { code: 'registrar', label: 'Responsable de la scolarité', sensitive: false, platform: false },
  { code: 'accountant', label: 'Comptable', sensitive: true, platform: false },
  { code: 'teacher', label: 'Enseignant', sensitive: false, platform: false },
  { code: 'student', label: 'Étudiant', sensitive: false, platform: false },
  { code: 'guardian', label: 'Parent / Tuteur', sensitive: false, platform: false },
] as const;

export type DefaultRoleCode = (typeof DEFAULT_ROLES)[number]['code'];

/** Portées possibles d'un rôle attribué (PERMISSIONS.md §1). */
export const ROLE_SCOPES = ['institution', 'campus', 'department', 'class'] as const;
export type RoleScope = (typeof ROLE_SCOPES)[number];
