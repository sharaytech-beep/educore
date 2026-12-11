import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { syncModuleCatalog, syncPermissionCatalog } from '@educore/database';
import { PrismaService } from '../database/prisma.service';

/**
 * Au démarrage, ajoute en base les permissions nouvellement déclarées dans packages/permissions.
 * Si la base est injoignable, l'API démarre quand même (/health le signale) et la synchronisation sera refaite
 * au prochain démarrage.
 */
@Injectable()
export class PermissionCatalogSync implements OnApplicationBootstrap {
  private readonly logger = new Logger(PermissionCatalogSync.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await syncModuleCatalog(this.prisma.db);
      const added = await syncPermissionCatalog(this.prisma.db);
      if (added > 0) this.logger.log(`${added} permission(s) ajoutée(s) au catalogue.`);
    } catch (error) {
      this.logger.error(
        `Synchronisation du catalogue des permissions impossible : ${(error as Error).message}`,
      );
    }
  }
}
