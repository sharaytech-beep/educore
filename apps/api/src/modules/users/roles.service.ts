import { HttpStatus, Injectable } from '@nestjs/common';
import {
  isCatalogPermission,
  isPlatformPermission,
  permissionLabel,
  PERMISSIONS,
  ROLE_TEMPLATES,
  type PermissionCode,
} from '@educore/permissions';
import { MODULE_CATALOG, moduleOfPermission } from '@educore/shared';
import type {
  PermissionGroup,
  RoleDetail,
  RoleDto,
  RoleInput,
  RoleTemplateDto,
  UpdateRoleInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  isUniqueViolation,
  notFound,
  violatedConstraint,
} from '../../core/common';
import { requireContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { RolesRepository } from './roles.repository';
import { UsersEvents } from './users.events';

type RoleRow = NonNullable<Awaited<ReturnType<RolesRepository['find']>>>;

/** Rôle dont la matrice est verrouillée : le directeur général garde toujours l'administration de l'établissement. */
const LOCKED_ROLE = 'institution_admin';

const TRANSVERSE: Record<string, string> = {
  institution: 'Établissement',
  users: 'Utilisateurs',
  roles: 'Rôles',
  audit: 'Journal d’audit',
  dashboard: 'Tableau de bord',
};

const nameTaken = () => conflict('NAME_TAKEN', 'Un rôle porte déjà ce nom.');

/**
 * Rôles de l'établissement (PRD §3.9) : rôles par défaut (non supprimables) et rôles personnalisés, matrice de
 * permissions. Pas d'escalade : on n'accorde à un rôle que des permissions d'établissement ; sans
 * roles.assignment.manage, seulement celles qu'on détient ; et on ne modifie jamais son propre rôle pour
 * s'ajouter des droits.
 */
@Injectable()
export class RolesService {
  constructor(
    private readonly repository: RolesRepository,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<RoleDto[]> {
    const [rows, counts] = await Promise.all([
      this.repository.list(),
      this.repository.memberCounts(),
    ]);
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      isSensitive: r.isSensitive,
      locked: r.code === LOCKED_ROLE,
      memberCount: counts.get(r.id) ?? 0,
      permissionCount: r._count.permissions,
    }));
  }

  async get(id: string): Promise<RoleDetail> {
    const row = await this.role(id);
    const counts = await this.repository.memberCounts();
    return this.detail(row, counts.get(row.id) ?? 0);
  }

  /** Catalogue groupé par module pour la matrice (permissions de plateforme exclues). */
  catalog(): PermissionGroup[] {
    const disabled = requireContext().disabledModules ?? new Set<string>();
    const groups = new Map<string, PermissionGroup>();
    for (const p of PERMISSIONS) {
      if (isPlatformPermission(p.code) && p.code !== 'platform.exceptional_access.review') continue;
      const module = moduleOfPermission(p.code);
      const key = module ?? p.code.split('.')[0]!;
      const label =
        MODULE_CATALOG.find((m) => m.code === module)?.name ?? TRANSVERSE[key] ?? 'Sécurité';
      const group = groups.get(key) ?? {
        module: key,
        label,
        disabled: module ? disabled.has(module) : false,
        permissions: [],
      };
      group.permissions.push({ code: p.code, label: permissionLabel(p.code) });
      groups.set(key, group);
    }
    return [...groups.values()];
  }

  templates(): RoleTemplateDto[] {
    return ROLE_TEMPLATES.map((t) => ({ ...t, permissions: [...t.permissions] }));
  }

  async create(input: RoleInput): Promise<RoleDetail> {
    const institutionId = currentInstitutionId();
    const codes = this.checkGrantable(input.permissions, []);
    try {
      const id = await this.repository.tx(async (tx) => {
        const role = await this.repository.create(
          {
            institutionId,
            name: input.name,
            description: input.description ?? null,
            isSensitive: input.isSensitive,
            isSystem: false,
            createdById: requireContext().userId ?? null,
          },
          tx,
        );
        const permissions = await this.repository.permissionIds(codes, tx);
        await this.repository.replacePermissions(institutionId, role.id, permissions, tx);
        await this.audit.log(
          {
            action: UsersEvents.roleCreated,
            entity: 'role',
            entityId: role.id,
            after: { name: role.name, isSensitive: role.isSensitive, permissions: codes },
          },
          tx,
        );
        return role.id;
      });
      return this.get(id);
    } catch (error) {
      if (isUniqueViolation(error) || violatedConstraint(error, ['roles_name_unique']))
        throw nameTaken();
      throw error;
    }
  }

  async update(id: string, input: UpdateRoleInput): Promise<RoleDetail> {
    const before = await this.role(id);
    if (before.isSystem && input.name !== undefined && input.name !== before.name) {
      throw conflict('SYSTEM_ROLE', 'Le nom d’un rôle par défaut ne se modifie pas.');
    }
    if (before.code === LOCKED_ROLE && input.isSensitive === false) {
      throw conflict(
        'ROLE_LOCKED',
        'La double authentification reste obligatoire pour le directeur général.',
      );
    }
    const data = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.isSensitive !== undefined ? { isSensitive: input.isSensitive } : {}),
    };
    try {
      await this.repository.update(id, { ...data, updatedById: requireContext().userId ?? null });
    } catch (error) {
      if (isUniqueViolation(error) || violatedConstraint(error, ['roles_name_unique']))
        throw nameTaken();
      throw error;
    }
    await this.audit.log({
      action: UsersEvents.roleUpdated,
      entity: 'role',
      entityId: id,
      before: {
        name: before.name,
        description: before.description,
        isSensitive: before.isSensitive,
      },
      after: data,
    });
    return this.get(id);
  }

  async setPermissions(id: string, permissions: string[]): Promise<RoleDetail> {
    const institutionId = currentInstitutionId();
    const before = await this.role(id);
    if (before.code === LOCKED_ROLE) {
      throw conflict(
        'ROLE_LOCKED',
        'Les permissions du directeur général ne se modifient pas : il garde toujours l’administration de l’établissement.',
      );
    }
    const current = before.permissions.map((p) => p.permission.code);
    const codes = this.checkGrantable(permissions, current);

    const ctx = requireContext();
    if (ctx.userId && (await this.repository.heldBy(id, ctx.userId))) {
      const added = codes.filter((c) => !current.includes(c) && !ctx.permissions?.has(c));
      if (added.length > 0) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'ROLE_ESCALATION',
          "Vous détenez ce rôle : vous ne pouvez pas lui ajouter des droits que vous n'avez pas.",
          { permissions: added },
        );
      }
    }

    await this.repository.tx(async (tx) => {
      const rows = await this.repository.permissionIds(codes, tx);
      await this.repository.replacePermissions(institutionId, id, rows, tx);
      await this.repository.update(id, { updatedById: ctx.userId ?? null }, tx);
      await this.audit.log(
        {
          action: UsersEvents.rolePermissionsUpdated,
          entity: 'role',
          entityId: id,
          before: { permissions: current },
          after: {
            permissions: codes,
            added: codes.filter((c) => !current.includes(c)),
            removed: current.filter((c) => !(codes as string[]).includes(c)),
          },
        },
        tx,
      );
    });
    return this.get(id);
  }

  /** Suppression logique d'un rôle personnalisé que personne ne détient. */
  async remove(id: string): Promise<void> {
    const role = await this.role(id);
    if (role.isSystem)
      throw conflict('SYSTEM_ROLE', 'Un rôle par défaut ne peut pas être supprimé.');
    if ((await this.repository.inUse(id)) || (await this.repository.pendingInvitations(id)) > 0) {
      throw conflict(
        'ROLE_IN_USE',
        'Ce rôle est attribué ou proposé dans une invitation en cours : retirez-le d’abord.',
      );
    }
    await this.repository.update(id, {
      deletedAt: new Date(),
      updatedById: requireContext().userId ?? null,
    });
    await this.audit.log({
      action: UsersEvents.roleDeleted,
      entity: 'role',
      entityId: id,
      before: { name: role.name },
    });
  }

  // ─── Outils ───

  /**
   * Permissions accordables : du catalogue, d'établissement (jamais de plateforme), et — sans
   * roles.assignment.manage — seulement celles qu'on détient (les permissions déjà présentes peuvent rester).
   */
  private checkGrantable(requested: string[], current: string[]): PermissionCode[] {
    const codes = [...new Set(requested)];
    const unknown = codes.filter((c) => !isCatalogPermission(c));
    if (unknown.length > 0) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'UNKNOWN_PERMISSION', 'Permission inconnue.', {
        permissions: unknown,
      });
    }
    const valid = codes as PermissionCode[];
    const platform = valid.filter(
      (c) => isPlatformPermission(c) && c !== 'platform.exceptional_access.review',
    );
    if (platform.length > 0) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'ROLE_ESCALATION',
        'Les permissions de la plateforme ne peuvent pas être attribuées à un rôle d’établissement.',
        { permissions: platform },
      );
    }
    const ctx = requireContext();
    if (!ctx.permissions?.has('roles.assignment.manage')) {
      const missing = valid.filter((c) => !current.includes(c) && !ctx.permissions?.has(c));
      if (missing.length > 0) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'ROLE_ESCALATION',
          "Vous ne pouvez pas accorder des droits que vous n'avez pas.",
          { permissions: missing },
        );
      }
    }
    return valid;
  }

  private async role(id: string): Promise<RoleRow> {
    const row = await this.repository.find(id);
    if (!row) throw notFound('Rôle introuvable.');
    return row;
  }

  private detail(row: RoleRow, memberCount: number): RoleDetail {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      isSystem: row.isSystem,
      isSensitive: row.isSensitive,
      locked: row.code === LOCKED_ROLE,
      memberCount,
      permissionCount: row._count.permissions,
      permissions: row.permissions.map((p) => p.permission.code).sort(),
    };
  }
}
