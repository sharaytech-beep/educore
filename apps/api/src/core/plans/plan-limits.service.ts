import { HttpStatus, Injectable } from '@nestjs/common';
import { withModuleParts } from '@educore/shared';
import { currentContext } from '../context/request-context';
import { ApiException } from '../errors/api-exception';
import { PlansRepository, type PlansClient } from './plans.repository';

export type LimitKind = 'students' | 'campuses' | 'users' | 'storage';

const LABELS: Record<LimitKind, (n: number) => string> = {
  students: (n) => `${n} étudiant${n > 1 ? 's' : ''}`,
  campuses: (n) => `${n} campus`,
  users: (n) => `${n} utilisateur${n > 1 ? 's' : ''}`,
  storage: (n) => `${n >= 1024 ? `${Math.round(n / 1024)} Go` : `${n} Mo`} de stockage`,
};

/**
 * Limites de l'offre souscrite (module 19, PRD §6.5), appliquées côté serveur par les modules qui créent des
 * étudiants, des campus, des utilisateurs ou des fichiers. Sans abonnement en cours : aucune limite (D-85).
 */
@Injectable()
export class PlanLimitsService {
  constructor(private readonly repository: PlansRepository) {}

  /** Modules permis par l'abonnement en cours (offre + à la carte) ; null sans abonnement : aucune restriction. */
  async allowedModules(institutionId: string): Promise<ReadonlySet<string> | null> {
    const subscription = await this.repository.currentSubscription(institutionId);
    return subscription
      ? withModuleParts([...subscription.plan.modules, ...subscription.extraModules])
      : null;
  }

  /**
   * Refuse l'ajout de `amount` éléments (octets pour le stockage) au-delà de la limite de l'offre.
   * Appelée dans une transaction, elle doit recevoir son client (`client`) : jamais une seconde connexion.
   */
  async assertCanAdd(kind: LimitKind, amount = 1, client?: PlansClient): Promise<void> {
    const institutionId = currentContext().institutionId;
    if (!institutionId) return;
    const subscription = await this.repository.currentSubscription(institutionId, client);
    if (!subscription) return;
    const plan = subscription.plan;
    const limit = {
      students: plan.maxStudents,
      campuses: plan.maxCampuses,
      users: plan.maxUsers,
      storage: plan.maxStorageMb,
    }[kind];
    if (limit === null) return;

    const [usage] = await this.repository.usage(institutionId, client);
    const used =
      kind === 'storage' ? Number(usage?.storage_bytes ?? 0) : Number(usage?.[kind] ?? 0);
    const max = kind === 'storage' ? limit * 1024 * 1024 : limit;
    if (used + amount > max) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'PLAN_LIMIT_REACHED',
        `Limite de l’offre ${plan.name} atteinte : ${LABELS[kind](limit)}. Contactez EDUCORE pour changer d’offre.`,
        { kind, limit, used: kind === 'storage' ? Math.ceil(used / 1024 / 1024) : used },
      );
    }
  }
}
