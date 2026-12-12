import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/** Accès Prisma de la bibliothèque numérique (module 22) ; établissement courant (extension + RLS). */
@Injectable()
export class LibraryRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(where: Prisma.LibraryResourceWhereInput, page: { skip: number; take: number }) {
    const filter = { AND: [where, { deletedAt: null }] };
    return Promise.all([
      this.prisma.db.libraryResource.findMany({
        where: filter,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...page,
      }),
      this.prisma.db.libraryResource.count({ where: filter }),
    ]);
  }

  categories(where: Prisma.LibraryResourceWhereInput) {
    return this.prisma.db.libraryResource.groupBy({
      by: ['category'],
      where: { AND: [where, { deletedAt: null }] },
      _count: { _all: true },
      orderBy: { category: 'asc' },
    });
  }

  /** Établissement actif désigné par son adresse (catalogue public du site). */
  institutionBySlug(slug: string) {
    return this.prisma.db.institution.findFirst({
      where: { slug, status: 'active', deletedAt: null },
      select: { id: true },
    });
  }

  find(id: string) {
    return this.prisma.db.libraryResource.findFirst({ where: { id, deletedAt: null } });
  }

  create(data: Prisma.LibraryResourceUncheckedCreateInput) {
    return this.prisma.db.libraryResource.create({ data });
  }

  update(id: string, data: Prisma.LibraryResourceUncheckedUpdateInput) {
    return this.prisma.db.libraryResource.update({ where: { id }, data });
  }

  remove(id: string, deletedById: string | null) {
    return this.prisma.db.libraryResource.update({
      where: { id },
      data: { deletedAt: new Date(), deletedById },
    });
  }
}
