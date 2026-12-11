import { Global, Module } from '@nestjs/common';
import { FilesRepository } from './files.repository';
import { FILE_SCANNER, NO_SCAN, StorageService } from './storage.service';

/** Service de stockage commun à tous les modules (D-10). */
@Global()
@Module({
  providers: [FilesRepository, StorageService, { provide: FILE_SCANNER, useValue: NO_SCAN }],
  exports: [StorageService],
})
export class StorageModule {}
