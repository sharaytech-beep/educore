import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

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

  currentSubscription(institutionId: string) {
    return this.prisma.db.subscription.findFirst({
      where: { institutionId, status: { in: ['trial', 'active'] } },
      include: { plan: true },
    });
  }

  /** Volumes (comptes uniquement) : d'un établissement, ou de tous si `institutionId` est absent. */
  usage(institutionId?: string): Promise<UsageRow[]> {
    return this.prisma.db.$queryRaw<UsageRow[]>`
      SELECT * FROM educore_institution_usage(${institutionId ?? null}::uuid)`;
  }
}
