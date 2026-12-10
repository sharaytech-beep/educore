import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../database/prisma.service';

type FilesClient = Pick<TenantTransactionClient, 'storedFile'>;

/** Métadonnées des fichiers (table files). Toujours filtrées par l'établissement courant. */
@Injectable()
export class FilesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.StoredFileUncheckedCreateInput, client?: FilesClient) {
    return (client ?? this.prisma.db).storedFile.create({ data });
  }

  findActive(id: string) {
    return this.prisma.db.storedFile.findFirst({ where: { id, deletedAt: null } });
  }

  async softDelete(id: string, client?: FilesClient): Promise<void> {
    await (client ?? this.prisma.db).storedFile.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }
}
