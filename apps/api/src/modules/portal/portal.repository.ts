import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/** Accès Prisma du module 17 (CLAUDE.md §4) : réglages des portails, supports de cours. */
@Injectable()
export class PortalRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Codes des rôles du compte dans l'établissement courant (RLS). */
  roleCodes(userId: string) {
    return this.prisma.db.userRole
      .findMany({ where: { userId }, select: { role: { select: { code: true } } } })
      .then((rows) => rows.map((r) => r.role.code));
  }

  // ─── Réglages ───

  findSettings() {
    return this.prisma.db.portalSettings.findFirst();
  }

  upsertSettings(
    institutionId: string,
    data: { adultPrivacy: boolean; majorityAge: number; updatedById: string | null },
  ) {
    return this.prisma.db.portalSettings.upsert({
      where: { institutionId },
      create: { institutionId, ...data },
      update: data,
    });
  }

  // ─── Supports de cours ───

  listMaterials(where: Prisma.CourseMaterialWhereInput, page: { skip: number; take: number }) {
    const filter = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.courseMaterial.findMany({
        where: filter,
        include: {
          academicClass: { select: { name: true } },
          subject: { select: { name: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...page,
      }),
      this.prisma.db.courseMaterial.count({ where: filter }),
    ]);
  }

  findMaterial(id: string) {
    return this.prisma.db.courseMaterial.findFirst({
      where: { id, deletedAt: null },
      include: {
        academicClass: { select: { name: true } },
        subject: { select: { name: true } },
      },
    });
  }

  createMaterial(data: Prisma.CourseMaterialUncheckedCreateInput) {
    return this.prisma.db.courseMaterial.create({ data });
  }

  removeMaterial(id: string, deletedById: string | null) {
    return this.prisma.db.courseMaterial.update({
      where: { id },
      data: { deletedAt: new Date(), deletedById },
    });
  }

  fileInfos(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.db.storedFile.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, mimeType: true, sizeBytes: true },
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
