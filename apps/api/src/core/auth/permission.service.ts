import { Injectable } from '@nestjs/common';
import type { User } from '@educore/database';
import { EXCEPTIONAL_ACCESS_PERMISSIONS, PLATFORM_PERMISSIONS } from '@educore/permissions';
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
    return codes;
  }
}
