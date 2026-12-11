import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { AcademicsModule } from '../academics/academics.module';
import { InstitutionModule } from '../institution/institution.module';
import { PendingInvitationsRepository } from './invitations.repository';
import { RolesRepository } from './roles.repository';
import { RolesService } from './roles.service';
import { PendingInvitationsController, RolesController, UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';
import { UsersWorkspace } from './users.workspace';

/**
 * Module 03 : administration des utilisateurs (membres, rôles attribués, sessions, activité), des rôles
 * (personnalisés, matrice de permissions) et des invitations en attente.
 */
@Module({
  imports: [AuthModule, InstitutionModule, AcademicsModule],
  controllers: [UsersController, RolesController, PendingInvitationsController],
  providers: [
    UsersRepository,
    UsersService,
    RolesRepository,
    RolesService,
    PendingInvitationsRepository,
    UsersWorkspace,
  ],
})
export class UsersModule {}
