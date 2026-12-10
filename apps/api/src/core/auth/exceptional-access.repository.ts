import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

/** Accès exceptionnels du Super Admin (table d'établissement : contexte requis). */
@Injectable()
export class ExceptionalAccessRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveInstitution(id: string) {
    return this.prisma.db.institution.findFirst({
      where: { id, deletedAt: null, status: 'active' },
      select: { id: true, name: true },
    });
  }

  create(data: { institutionId: string; userId: string; reason: string; expiresAt: Date }) {
    return this.prisma.db.exceptionalAccessGrant.create({ data });
  }

  findById(id: string) {
    return this.prisma.db.exceptionalAccessGrant.findUnique({ where: { id } });
  }

  revoke(id: string, revokedById: string) {
    return this.prisma.db.exceptionalAccessGrant.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date(), revokedById },
    });
  }

  async list(skip: number, take: number) {
    const [total, rows] = await Promise.all([
      this.prisma.db.exceptionalAccessGrant.count(),
      this.prisma.db.exceptionalAccessGrant.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { user: { select: { email: true, firstName: true, lastName: true } } },
      }),
    ]);
    return { total, rows };
  }

  /** Adresses des personnes qui peuvent voir et révoquer les accès exceptionnels de l'établissement courant. */
  async reviewerEmails(): Promise<string[]> {
    const rows = await this.prisma.db.userRole.findMany({
      where: {
        role: {
          deletedAt: null,
          permissions: { some: { permission: { code: 'platform.exceptional_access.review' } } },
        },
        user: { status: 'active', deletedAt: null },
      },
      select: { user: { select: { email: true } } },
    });
    return [...new Set(rows.map((r) => r.user.email))];
  }
}
