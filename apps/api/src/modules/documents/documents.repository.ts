import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/** Accès Prisma du module 08 : modèles personnalisés et registre des documents émis. */
@Injectable()
export class DocumentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Modèles ─────────────────────────────────────────────────────────────────

  listTemplates() {
    return this.prisma.db.documentTemplate.findMany();
  }

  findTemplate(key: string) {
    return this.prisma.db.documentTemplate.findFirst({ where: { key } });
  }

  upsertTemplate(
    institutionId: string,
    key: string,
    data: { title: string; body: string; css: string | null },
    userId: string | null,
  ) {
    return this.prisma.db.documentTemplate.upsert({
      where: { institutionId_key: { institutionId, key } },
      create: { institutionId, key, ...data, createdById: userId, updatedById: userId },
      update: { ...data, version: { increment: 1 }, updatedById: userId },
    });
  }

  deleteTemplate(id: string) {
    return this.prisma.db.documentTemplate.delete({ where: { id } });
  }

  // ─── Registre ────────────────────────────────────────────────────────────────

  createDocument(data: Prisma.GeneratedDocumentUncheckedCreateInput) {
    return this.prisma.db.generatedDocument.create({ data });
  }

  listDocuments(
    where: Prisma.GeneratedDocumentWhereInput,
    orderBy: Prisma.GeneratedDocumentOrderByWithRelationInput[],
    page: { skip: number; take: number },
  ) {
    return Promise.all([
      this.prisma.db.generatedDocument.findMany({ where, orderBy, ...page }),
      this.prisma.db.generatedDocument.count({ where }),
    ]);
  }

  findDocument(id: string) {
    return this.prisma.db.generatedDocument.findFirst({ where: { id } });
  }

  countByNumber(number: string) {
    return this.prisma.db.generatedDocument.count({ where: { number, revokedAt: null } });
  }

  findByCode(code: string) {
    return this.prisma.db.generatedDocument.findFirst({ where: { verificationCode: code } });
  }

  revoke(id: string, reason: string, userId: string | null) {
    return this.prisma.db.generatedDocument.update({
      where: { id },
      data: { revokedAt: new Date(), revokeReason: reason, revokedById: userId },
    });
  }

  /** Établissement d'un code de vérification : seule lecture hors établissement (fonction SECURITY DEFINER). */
  async institutionOfCode(code: string): Promise<string | null> {
    const rows = await this.prisma.db.$queryRaw<{ id: string | null }[]>`
      SELECT educore_document_institution(${code}) AS id`;
    return rows[0]?.id ?? null;
  }

  institution(id: string) {
    return this.prisma.db.institution.findUnique({
      where: { id },
      select: { id: true, name: true, officialName: true, city: true },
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
