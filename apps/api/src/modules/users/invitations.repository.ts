import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';

/** Invitations en attente de l'établissement courant (RLS), pour l'écran d'administration. */
@Injectable()
export class PendingInvitationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(params: { q?: string; skip: number; take: number }) {
    const where = {
      acceptedAt: null,
      revokedAt: null,
      ...(params.q ? { email: { contains: params.q.toLowerCase() } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.invitation.count({ where }),
      this.prisma.db.invitation.findMany({
        where,
        include: { role: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return { total, rows };
  }
}
