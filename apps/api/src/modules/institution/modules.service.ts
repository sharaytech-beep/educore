import { HttpStatus, Injectable } from '@nestjs/common';
import {
  activationBlockers,
  isModuleCode,
  MODULE_CATALOG,
  parentModule,
  type ModuleCode,
} from '@educore/shared';
import type { InstitutionModuleDto } from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { PlanLimitsService } from '../../core/plans/plan-limits.service';
import { ApiException } from '../../core/errors/api-exception';
import { currentInstitutionId, currentUserId, notFound } from './common';
import { InstitutionEvents } from './institution.events';
import { ModulesRepository } from './modules.repository';

/**
 * Activation des modules par l'établissement (PRD §6.4, D-19). Sans choix explicite, un module est activé.
 * Désactiver un module ne supprime aucune donnée : ses routes répondent 403 MODULE_DISABLED et son menu disparaît.
 */
@Injectable()
export class ModulesService {
  constructor(
    private readonly repository: ModulesRepository,
    private readonly audit: AuditService,
    private readonly plans: PlanLimitsService,
  ) {}

  async list(): Promise<InstitutionModuleDto[]> {
    const [catalog, activations, allowed] = await Promise.all([
      this.repository.catalog(),
      this.repository.activations(currentInstitutionId()),
      this.plans.allowedModules(currentInstitutionId()),
    ]);
    const choice = new Map(activations.map((a) => [a.moduleCode, a.enabled]));
    const chosen = (code: string) => choice.get(code) ?? true;
    // Le registre du code fait foi : un module retiré du code n'est plus proposé.
    return catalog
      .filter((m) => isModuleCode(m.code))
      .map((m) => ({
        code: m.code,
        name: m.name,
        description: m.description,
        version: m.version,
        dependencies: m.dependencies,
        status: m.status,
        // Une partie de module est fermée avec lui ; son propre choix est gardé pour la réouverture.
        enabled: chosen(m.code) && chosen(parentModule(m.code) ?? m.code),
        inPlan: allowed ? allowed.has(m.code) : null,
      }));
  }

  async setEnabled(code: string, enabled: boolean): Promise<InstitutionModuleDto> {
    if (!isModuleCode(code)) throw notFound('Module introuvable.');
    const modules = await this.list();
    const current = modules.find((m) => m.code === code);
    if (!current) throw notFound('Module introuvable.');
    if (current.enabled === enabled) return current;
    // Module 19 : le directeur n'active que les modules de son offre (ou achetés à la carte).
    const allowed = enabled ? await this.plans.allowedModules(currentInstitutionId()) : null;
    if (allowed && !allowed.has(code)) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'MODULE_NOT_IN_PLAN',
        'Ce module ne fait pas partie de votre offre. Contactez EDUCORE pour l’ajouter.',
      );
    }

    const state = new Map(modules.map((m) => [m.code, m.enabled]));
    const blockers = activationBlockers(code, enabled, (c: ModuleCode) => state.get(c) ?? true);
    if (blockers.length > 0) {
      const names = blockers.map((b) => MODULE_CATALOG.find((m) => m.code === b)?.name ?? b);
      throw new ApiException(
        HttpStatus.CONFLICT,
        enabled ? 'MODULE_DEPENDENCY_DISABLED' : 'MODULE_REQUIRED_BY_OTHERS',
        enabled
          ? `Activez d'abord : ${names.join(', ')}.`
          : `Ce module est utilisé par : ${names.join(', ')}. Désactivez-les d'abord.`,
        { modules: blockers },
      );
    }

    const institutionId = currentInstitutionId();
    await this.repository.setEnabled(institutionId, code, enabled, currentUserId());
    await this.audit.log({
      action: enabled ? InstitutionEvents.moduleEnabled : InstitutionEvents.moduleDisabled,
      entity: 'module',
      entityId: null,
      before: { module: code, enabled: current.enabled },
      after: { module: code, enabled },
    });
    return { ...current, enabled };
  }
}
