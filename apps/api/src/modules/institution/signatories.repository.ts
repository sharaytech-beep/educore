import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

@Injectable()
export class SignatoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.db.institutionSignatory.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { fullName: 'asc' }],
    });
  }

  find(id: string) {
    return this.prisma.db.institutionSignatory.findFirst({ where: { id, deletedAt: null } });
  }

  create(data: Prisma.InstitutionSignatoryUncheckedCreateInput) {
    return this.prisma.db.institutionSignatory.create({ data });
  }

  update(id: string, data: Prisma.InstitutionSignatoryUncheckedUpdateInput) {
    return this.prisma.db.institutionSignatory.update({ where: { id }, data });
  }
}
