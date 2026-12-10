import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type YearsClient = Pick<TenantTransactionClient, 'academicYear'>;
const notDeleted = { deletedAt: null };
const withPeriods = {
  periods: {
    where: notDeleted,
    orderBy: [{ startDate: 'asc' as const }, { sortOrder: 'asc' as const }],
  },
};

@Injectable()
export class AcademicYearsRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  async list(params: { skip: number; take: number; q?: string }) {
    const where: Prisma.AcademicYearWhereInput = {
      ...notDeleted,
      ...(params.q ? { name: { contains: params.q, mode: 'insensitive' } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.academicYear.count({ where }),
      this.prisma.db.academicYear.findMany({
        where,
        orderBy: { startDate: 'desc' },
        skip: params.skip,
        take: params.take,
        include: withPeriods,
      }),
    ]);
    return { total, rows };
  }

  find(id: string) {
    return this.prisma.db.academicYear.findFirst({
      where: { id, ...notDeleted },
      include: withPeriods,
    });
  }

  /** `client` : lecture dans la transaction de l'appelant (pas de seconde connexion pendant une transaction). */
  findCurrent(client?: YearsClient) {
    return (client ?? this.prisma.db).academicYear.findFirst({
      where: { isCurrent: true, ...notDeleted },
    });
  }

  findPlain(id: string, client?: YearsClient) {
    return (client ?? this.prisma.db).academicYear.findFirst({ where: { id, ...notDeleted } });
  }

  options() {
    return this.prisma.db.academicYear.findMany({
      where: notDeleted,
      orderBy: { startDate: 'desc' },
      select: { id: true, name: true, status: true, isCurrent: true },
    });
  }

  create(tx: TenantTransactionClient, data: Prisma.AcademicYearUncheckedCreateInput) {
    return tx.academicYear.create({ data });
  }

  update(tx: TenantTransactionClient, id: string, data: Prisma.AcademicYearUncheckedUpdateInput) {
    return tx.academicYear.update({ where: { id }, data });
  }

  async clearCurrent(tx: TenantTransactionClient): Promise<void> {
    await tx.academicYear.updateMany({
      where: { isCurrent: true, ...notDeleted },
      data: { isCurrent: false },
    });
  }

  findPeriod(id: string) {
    return this.prisma.db.academicPeriod.findFirst({
      where: { id, ...notDeleted },
      include: { academicYear: true },
    });
  }

  createPeriod(tx: TenantTransactionClient, data: Prisma.AcademicPeriodUncheckedCreateInput) {
    return tx.academicPeriod.create({ data });
  }

  updatePeriod(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.AcademicPeriodUncheckedUpdateInput,
  ) {
    return tx.academicPeriod.update({ where: { id }, data });
  }
}
