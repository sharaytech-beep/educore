import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

const withStudent = {
  student: { select: { firstName: true, lastName: true, matricule: true } },
} as const;

/** Accès Prisma des demandes de documents (module 08). */
@Injectable()
export class StudentDocumentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  createRequest(data: Prisma.DocumentRequestUncheckedCreateInput) {
    return this.prisma.db.documentRequest.create({ data, include: withStudent });
  }

  findPending(studentId: string, templateKey: string) {
    return this.prisma.db.documentRequest.findFirst({
      where: { studentId, templateKey, status: 'pending' },
    });
  }

  findRequest(id: string) {
    return this.prisma.db.documentRequest.findFirst({ where: { id }, include: withStudent });
  }

  listRequests(
    where: Prisma.DocumentRequestWhereInput,
    orderBy: Prisma.DocumentRequestOrderByWithRelationInput[],
    page: { skip: number; take: number },
  ) {
    return Promise.all([
      this.prisma.db.documentRequest.findMany({ where, orderBy, ...page, include: withStudent }),
      this.prisma.db.documentRequest.count({ where }),
    ]);
  }

  /** Changement d'état conditionnel : n'aboutit que si la demande est encore en attente (pas de double traitement). */
  async closeRequest(id: string, data: Prisma.DocumentRequestUncheckedUpdateManyInput) {
    const { count } = await this.prisma.db.documentRequest.updateMany({
      where: { id, status: 'pending' },
      data,
    });
    return count === 1;
  }

  setDocument(id: string, documentId: string) {
    return this.prisma.db.documentRequest.update({ where: { id }, data: { documentId } });
  }

  /** Génération échouée après validation : la demande redevient en attente. */
  reopen(id: string) {
    return this.prisma.db.documentRequest.update({
      where: { id },
      data: { status: 'pending', reviewedById: null, reviewedAt: null },
    });
  }

  userNames(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return Promise.resolve([]);
    return this.prisma.db.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, firstName: true, lastName: true },
    });
  }
}
