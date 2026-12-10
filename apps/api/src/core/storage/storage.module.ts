import { Global, Module } from '@nestjs/common';
import { FilesRepository } from './files.repository';
import { StorageService } from './storage.service';

/** Service de stockage commun à tous les modules (D-10). */
@Global()
@Module({
  providers: [FilesRepository, StorageService],
  exports: [StorageService],
})
export class StorageModule {}
