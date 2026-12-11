import { Global, Module } from '@nestjs/common';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceRegistry } from './workspace.registry';

/** Registres communs (recherche globale, indicateurs du tableau de bord), remplis par les modules. */
@Global()
@Module({
  controllers: [WorkspaceController],
  providers: [WorkspaceRegistry],
  exports: [WorkspaceRegistry],
})
export class WorkspaceModule {}
