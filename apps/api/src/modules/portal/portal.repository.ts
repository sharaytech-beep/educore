import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/** Accès Prisma du module 17 (CLAUDE.md §4) : réglages des portails, supports de cours. */
@Injectable()
export class PortalRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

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

  // ─── Rendus des exercices (D-107) ───

  submissionsOf(materialIds: string[], studentId: string) {
    if (materialIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.materialSubmission.findMany({
      where: { materialId: { in: materialIds }, studentId },
    });
  }

  async submissionCounts(materialIds: string[]): Promise<Map<string, number>> {
    if (materialIds.length === 0) return new Map();
    const rows = await this.prisma.db.materialSubmission.groupBy({
      by: ['materialId'],
      where: { materialId: { in: materialIds } },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.materialId, r._count._all]));
  }

  findSubmission(materialId: string, studentId: string) {
    return this.prisma.db.materialSubmission.findUnique({
      where: { materialId_studentId: { materialId, studentId } },
    });
  }

  findSubmissionById(materialId: string, id: string) {
    return this.prisma.db.materialSubmission.findFirst({ where: { id, materialId } });
  }

  listSubmissions(materialId: string) {
    return this.prisma.db.materialSubmission.findMany({ where: { materialId } });
  }

  saveSubmission(
    data: Prisma.MaterialSubmissionUncheckedCreateInput,
    update: Prisma.MaterialSubmissionUncheckedUpdateInput,
  ) {
    return this.prisma.db.materialSubmission.upsert({
      where: {
        materialId_studentId: { materialId: data.materialId, studentId: data.studentId },
      },
      create: data,
      update,
    });
  }

  setFeedback(id: string, data: { feedback: string; reviewedById: string | null }) {
    return this.prisma.db.materialSubmission.update({
      where: { id },
      data: { ...data, reviewedAt: new Date() },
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
