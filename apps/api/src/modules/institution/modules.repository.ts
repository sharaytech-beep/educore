import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';

/** Registre des modules (table de plateforme) et activation par l'établissement courant. */
@Injectable()
export class ModulesRepository {
  constructor(private readonly prisma: PrismaService) {}

  catalog() {
    return this.prisma.db.module.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  activations(institutionId: string) {
    return this.prisma.db.institutionModule.findMany({
      where: { institutionId },
      select: { moduleCode: true, enabled: true },
    });
  }

  setEnabled(institutionId: string, moduleCode: string, enabled: boolean, userId: string | null) {
    return this.prisma.db.institutionModule.upsert({
      where: { institutionId_moduleCode: { institutionId, moduleCode } },
      create: { institutionId, moduleCode, enabled, updatedById: userId },
      update: { enabled, updatedById: userId },
    });
  }
}
