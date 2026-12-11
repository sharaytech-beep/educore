/**
 * Synchronisation du catalogue des permissions et création des rôles par défaut d'un établissement.
 * Utilisé par l'API (démarrage, création d'établissement) et par le seed de développement.
 */
import {
  defaultPermissionsFor,
  INSTITUTION_DEFAULT_ROLES,
  PERMISSIONS,
} from '@educore/permissions';
import { MODULE_CATALOG } from '@educore/shared';
import type { Prisma } from '@prisma/client';

/** Forme minimale attendue : accepte le client Prisma de base comme le client isolé par établissement. */
interface CatalogClient {
  permission: {
    findMany(args: { select: { code: true } }): PromiseLike<Array<{ code: string }>>;
    createMany(args: {
      data: Array<{ code: string; module: string; description: string | null }>;
      skipDuplicates: boolean;
    }): PromiseLike<unknown>;
  };
}
interface ModuleCatalogClient {
  module: {
    upsert(args: {
      where: { code: string };
      create: Prisma.ModuleCreateInput;
      update: Prisma.ModuleUpdateInput;
    }): PromiseLike<unknown>;
  };
}
type RolesClient = Pick<Prisma.TransactionClient, 'permission' | 'role' | 'rolePermission'>;

/**
 * Ajoute au catalogue en base les permissions déclarées dans packages/permissions.
 * Ne supprime jamais une permission (des rôles peuvent encore la référencer).
 */
export async function syncPermissionCatalog(client: CatalogClient): Promise<number> {
  const existing = new Set(
    (await client.permission.findMany({ select: { code: true } })).map((p) => p.code),
  );
  const missing = PERMISSIONS.filter((p) => !existing.has(p.code));
  if (missing.length > 0) {
    await client.permission.createMany({
      data: missing.map((p) => ({
        code: p.code,
        module: p.code.split('.')[0] ?? p.code,
        description: 'description' in p ? p.description : null,
      })),
      skipDuplicates: true,
    });
  }
  return missing.length;
}

/**
 * Crée dans un établissement les rôles par défaut (Directeur général, Directeur des études…) et leurs permissions.
 * Idempotent : un rôle déjà présent n'est pas modifié (l'établissement a pu l'adapter).
 * Le client doit être dans le contexte de cet établissement (ou être le propriétaire des tables, pour le seed).
 */
export async function provisionDefaultRoles(
  client: RolesClient,
  institutionId: string,
): Promise<Record<string, string>> {
  const permissionIds = new Map(
    (await client.permission.findMany({ select: { id: true, code: true } })).map((p) => [
      p.code,
      p.id,
    ]),
  );
  const roleIds: Record<string, string> = {};

  for (const def of INSTITUTION_DEFAULT_ROLES) {
    const found = await client.role.findFirst({
      where: { institutionId, code: def.code },
      select: { id: true },
    });
    if (found) {
      roleIds[def.code] = found.id;
      continue;
    }
    const role = await client.role.create({
      data: {
        institutionId,
        code: def.code,
        name: def.label,
        isSystem: true,
        isSensitive: def.sensitive,
      },
      select: { id: true },
    });
    roleIds[def.code] = role.id;

    const grants = defaultPermissionsFor(def.code).flatMap(({ code, grant }) => {
      const permissionId = permissionIds.get(code);
      return permissionId ? [{ institutionId, roleId: role.id, permissionId, grant }] : [];
    });
    if (grants.length > 0) await client.rolePermission.createMany({ data: grants });
  }
  return roleIds;
}

/**
 * Recopie le registre des modules (packages/shared/src/modules.ts) dans la table `modules`.
 * Met à jour nom, description, version et dépendances ; ne touche jamais au statut (maintenance), décidé par
 * le Super Admin. Ne supprime aucun module : des établissements peuvent y avoir des données.
 */
export async function syncModuleCatalog(client: ModuleCatalogClient): Promise<void> {
  for (const [index, module] of MODULE_CATALOG.entries()) {
    const data = {
      name: module.name,
      description: module.description,
      version: module.version,
      dependencies: [...module.dependencies],
      sortOrder: index + 1,
    };
    await client.module.upsert({
      where: { code: module.code },
      create: { code: module.code, ...data },
      update: data,
    });
  }
}
