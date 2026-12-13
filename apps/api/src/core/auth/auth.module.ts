import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessRepository } from './access.repository';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { ExceptionalAccessController } from './exceptional-access.controller';
import { ExceptionalAccessRepository } from './exceptional-access.repository';
import { ExceptionalAccessService } from './exceptional-access.service';
import { InvitationRepository } from './invitation.repository';
import { InvitationService } from './invitation.service';
import { InvitationsController } from './invitations.controller';
import { MfaService } from './mfa.service';
import { PermissionCatalogSync } from './permission-catalog.sync';
import { PermissionService } from './permission.service';
import { SessionService } from './session.service';

/** Socle : authentification, sessions, MFA, invitations, accès exceptionnel, guard central (module 01). */
@Module({
  controllers: [AuthController, InvitationsController, ExceptionalAccessController],
  providers: [
    AuthRepository,
    AccessRepository,
    InvitationRepository,
    ExceptionalAccessRepository,
    SessionService,
    PermissionService,
    AuthService,
    MfaService,
    InvitationService,
    ExceptionalAccessService,
    PermissionCatalogSync,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [SessionService, AuthService, PermissionService, InvitationService],
})
export class AuthModule {}
