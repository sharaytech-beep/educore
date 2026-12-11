import { Injectable } from '@nestjs/common';
import type { User } from '@educore/database';
import { EXCEPTIONAL_ACCESS_PERMISSIONS, PLATFORM_PERMISSIONS } from '@educore/permissions';
import { moduleOfPermission } from '@educore/shared';
import type { RequestContext } from '../context/request-context';
import { AccessRepository } from './access.repository';

/** Calcule les permissions effectives d'un utilisateur dans le contexte courant. */
@Injectable()
export class PermissionService {
  constructor(private readonly access: AccessRepository) {}

  async resolve(ctx: RequestContext, user: User): Promise<ReadonlySet<string>> {
    const codes = new Set<string>(user.isPlatformAdmin ? PLATFORM_PERMISSIONS : []);
    if (ctx.institutionId && ctx.access === 'member') {
      for (const code of await this.access.permissionCodes(user.id)) codes.add(code);
    } else if (ctx.institutionId && ctx.access === 'exceptional') {
      // Accès exceptionnel : lecture seule (PRD §3.1).
      for (const code of EXCEPTIONAL_ACCESS_PERMISSIONS) codes.add(code);
    }
    // Module désactivé : ses permissions disparaissent (menus, boutons), ses données restent.
    const disabled = ctx.disabledModules;
    if (disabled && disabled.size > 0) {
      for (const code of codes) {
        const module = moduleOfPermission(code);
        if (module && disabled.has(module)) codes.delete(code);
      }
    }
    return codes;
  }

  /** Modules désactivés par l'établissement, et modules en maintenance sur la plateforme. */
  async disabledModules(institutionId: string): Promise<ReadonlySet<string>> {
    return new Set(await this.access.disabledModules(institutionId));
  }
}
