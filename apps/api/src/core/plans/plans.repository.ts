import { Injectable } from '@nestjs/common';
import type { TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../database/prisma.service';

/**
 * Client des lectures de limites : la transaction en cours quand l'appelant en a ouvert une. Lire sur une
 * autre connexion pendant qu'une transaction en garde une épuise le pool sous accès concurrent.
 */
export type PlansClient = Pick<TenantTransactionClient, 'subscription' | '$queryRaw'>;

export interface UsageRow {
  institution_id: string;
  students: bigint;
  users: bigint;
  campuses: bigint;
  storage_bytes: bigint;
}

/** Abonnement en cours et volumes d'un établissement (tables de plateforme, fonction SECURITY DEFINER). */
@Injectable()
export class PlansRepository {
  constructor(private readonly prisma: PrismaService) {}

  currentSubscription(institutionId: string, client?: PlansClient) {
    return (client ?? this.prisma.db).subscription.findFirst({
      where: { institutionId, status: { in: ['trial', 'active'] } },
      include: { plan: true },
    });
  }

  /** Volumes (comptes uniquement) : d'un établissement, ou de tous si `institutionId` est absent. */
  usage(institutionId?: string, client?: PlansClient): Promise<UsageRow[]> {
    return (client ?? this.prisma.db).$queryRaw<UsageRow[]>`
      SELECT * FROM educore_institution_usage(${institutionId ?? null}::uuid)`;
  }
}
