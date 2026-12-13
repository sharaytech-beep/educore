/**
 * Catalogue des permissions d'EDUCORE et rôles par défaut.
 * Nommage : <module>.<ressource>.<action> (CLAUDE.md §6, PERMISSIONS.md).
 * Les codes viennent de `permissions.generated.ts`, transcrit de la matrice de PERMISSIONS.md.
 */
import { PERMISSIONS } from './permissions.generated';

export { PERMISSIONS };

export const PERMISSION_CODE_PATTERN = /^[a-z][a-z_]*\.[a-z][a-z_]*\.[a-z][a-z_]*$/;

/** Code d'une permission du catalogue : une faute de frappe est une erreur de compilation. */
export type PermissionCode = (typeof PERMISSIONS)[number]['code'];

export type PermissionGrant = 'full' | 'policy';

export function isPermissionCode(value: string): boolean {
  return PERMISSION_CODE_PATTERN.test(value);
}

const KNOWN = new Set<string>(PERMISSIONS.map((p) => p.code));

export function isCatalogPermission(value: string): value is PermissionCode {
  return KNOWN.has(value);
}

/**
 * Rôles par défaut (PERMISSIONS.md §2). Un rôle « sensible » impose le MFA.
 * Le Directeur des études est sensible depuis la validation du module 01 (10/12/2026).
 */
export const DEFAULT_ROLES = [
  { code: 'platform_admin', label: 'Super Admin', sensitive: true, platform: true },
  { code: 'institution_admin', label: 'Directeur général', sensitive: true, platform: false },
  { code: 'academic_director', label: 'Directeur des études', sensitive: true, platform: false },
  { code: 'registrar', label: 'Responsable de la scolarité', sensitive: false, platform: false },
  { code: 'accountant', label: 'Comptable', sensitive: true, platform: false },
  { code: 'teacher', label: 'Enseignant', sensitive: false, platform: false },
  { code: 'student', label: 'Étudiant', sensitive: false, platform: false },
  { code: 'guardian', label: 'Parent / Tuteur', sensitive: false, platform: false },
  { code: 'hr_manager', label: 'Responsable RH', sensitive: true, platform: false },
] as const;

export type DefaultRoleCode = (typeof DEFAULT_ROLES)[number]['code'];

/** Rôles copiés dans chaque établissement (tous sauf le Super Admin, qui est un rôle de plateforme). */
export const INSTITUTION_DEFAULT_ROLES = DEFAULT_ROLES.filter((role) => !role.platform);

/** Portées possibles d'un rôle attribué (PERMISSIONS.md §1). */
export const ROLE_SCOPES = ['institution', 'campus', 'department', 'class'] as const;
export type RoleScope = (typeof ROLE_SCOPES)[number];

/** Permissions accordées par défaut à un rôle, avec leur nature (complète ou limitée par une policy). */
export function defaultPermissionsFor(
  role: DefaultRoleCode,
): Array<{ code: PermissionCode; grant: PermissionGrant }> {
  return PERMISSIONS.flatMap((permission) => {
    const grant = (permission.roles as Partial<Record<DefaultRoleCode, PermissionGrant>>)[role];
    return grant ? [{ code: permission.code, grant }] : [];
  });
}

/** Permissions de plateforme, réservées au Super Admin et vérifiées hors établissement. */
export const PLATFORM_PERMISSIONS: ReadonlySet<PermissionCode> = new Set(
  defaultPermissionsFor('platform_admin').map((p) => p.code),
);

export function isPlatformPermission(code: PermissionCode): boolean {
  return PLATFORM_PERMISSIONS.has(code);
}

/** Permission accordée à une portée donnée. */
export interface PermissionAssignment {
  code: string;
  scopeType: RoleScope;
  scopeId: string | null;
}

/**
 * Vrai si l'une des attributions accorde la permission, quelle que soit sa portée.
 * La vérification fine (tel campus, telle classe) relève des policies de chaque module.
 */
export function can(assignments: readonly PermissionAssignment[], code: PermissionCode): boolean {
  return assignments.some((a) => a.code === code);
}

/**
 * Permissions d'un accès exceptionnel du Super Admin (PRD §3.1) : LECTURE SEULE,
 * limitée aux permissions de lecture du Directeur général.
 */
export const EXCEPTIONAL_ACCESS_PERMISSIONS: readonly PermissionCode[] = defaultPermissionsFor(
  'institution_admin',
)
  .map((p) => p.code)
  .filter((code) => code.endsWith('.read'));
