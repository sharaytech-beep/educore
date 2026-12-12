import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import {
  assignRoleSchema,
  listQuerySchema,
  MEMBER_STATUS_LABELS,
  roleSchema,
  rolePermissionsSchema,
  updateRoleSchema,
  updateUserSchema,
  userListQuerySchema,
  type AssignRoleInput,
  type ListQuery,
  type PaginatedResult,
  type PendingInvitationDto,
  type RoleInput,
  type RolePermissionsInput,
  type UpdateRoleInput,
  type UpdateUserInput,
  type UserListQuery,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import { ApiException } from '../../core/errors/api-exception';
import { MAX_EXPORT_ROWS, sendXlsx } from '../../core/export/xlsx';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { paginated, skipTake } from '../../core/common';
import { SitesService } from '../institution/sites.service';
import { PendingInvitationsRepository } from './invitations.repository';
import { RolesService } from './roles.service';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @RequirePermission('users.user.read')
  @Get()
  list(@Query(new ZodValidationPipe(userListQuerySchema)) query: UserListQuery) {
    return this.users.list(query);
  }

  /** Export Excel de la liste filtrée (mêmes filtres que la liste). */
  @RequirePermission('users.user.read')
  @Get('export')
  async export(
    @Query(new ZodValidationPipe(userListQuerySchema)) query: UserListQuery,
    @Res() res: Response,
  ): Promise<void> {
    const { total, items } = await this.users.listAll(query, MAX_EXPORT_ROWS);
    if (total > MAX_EXPORT_ROWS) {
      throw new ApiException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'EXPORT_TOO_LARGE',
        `L'export est limité à ${MAX_EXPORT_ROWS.toLocaleString('fr-SN')} lignes : précisez les filtres.`,
      );
    }
    await sendXlsx(
      res,
      'utilisateurs',
      'Utilisateurs',
      [
        { header: 'Nom', width: 22, value: (u) => u.lastName },
        { header: 'Prénom', width: 22, value: (u) => u.firstName },
        { header: 'E-mail', width: 32, value: (u) => u.email },
        { header: 'Statut', width: 12, value: (u) => MEMBER_STATUS_LABELS[u.status] },
        {
          header: 'Rôles',
          width: 40,
          value: (u) =>
            u.roles
              .map((r) => (r.scopeLabel ? `${r.roleName} (${r.scopeLabel})` : r.roleName))
              .join(', '),
        },
        {
          header: 'Code de connexion par e-mail',
          width: 14,
          value: (u) => (u.mfaEnabled ? 'Oui' : 'Non'),
        },
        {
          header: 'Dernière connexion',
          width: 18,
          format: 'dd/mm/yyyy hh:mm',
          value: (u) => (u.lastLoginAt ? new Date(u.lastLoginAt) : null),
        },
      ],
      items,
    );
  }

  @RequirePermission('users.user.read')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @RequirePermission('users.user.update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserInput,
  ) {
    return this.users.update(id, body);
  }

  @RequirePermission('users.user.deactivate')
  @Post(':id/deactivate')
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.setActive(id, false);
  }

  @RequirePermission('users.user.deactivate')
  @Post(':id/activate')
  activate(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.setActive(id, true);
  }

  @RequirePermission('users.user.read')
  @Get(':id/activity')
  activity(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery,
  ) {
    return this.users.activity(id, query);
  }

  @RequirePermission('users.session.revoke')
  @Delete(':id/sessions/:sessionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<void> {
    await this.users.revokeSession(id, sessionId);
  }

  @RequirePermission('users.session.revoke')
  @Post(':id/sessions/revoke-all')
  async revokeAll(@Param('id', ParseUUIDPipe) id: string) {
    return { revoked: await this.users.revokeAllSessions(id) };
  }

  @RequirePermission('roles.assignment.manage')
  @Post(':id/roles')
  assignRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(assignRoleSchema)) body: AssignRoleInput,
  ) {
    return this.users.assignRole(id, body);
  }

  @RequirePermission('roles.assignment.manage')
  @Delete(':id/roles/:assignmentId')
  removeRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
  ) {
    return this.users.removeRole(id, assignmentId);
  }
}

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @RequirePermission('roles.role.read')
  @Get()
  list() {
    return this.roles.list();
  }

  @RequirePermission('roles.role.read')
  @Get('catalog')
  catalog() {
    return this.roles.catalog();
  }

  @RequirePermission('roles.role.manage')
  @Get('templates')
  templates() {
    return this.roles.templates();
  }

  @RequirePermission('roles.role.read')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.roles.get(id);
  }

  @RequirePermission('roles.role.manage')
  @Post()
  create(@Body(new ZodValidationPipe(roleSchema)) body: RoleInput) {
    return this.roles.create(body);
  }

  @RequirePermission('roles.role.manage')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateRoleSchema)) body: UpdateRoleInput,
  ) {
    return this.roles.update(id, body);
  }

  @RequirePermission('roles.role.manage')
  @Put(':id/permissions')
  setPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(rolePermissionsSchema)) body: RolePermissionsInput,
  ) {
    return this.roles.setPermissions(id, body.permissions);
  }

  @RequirePermission('roles.role.manage')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.roles.remove(id);
  }
}

/** Invitations en attente (création, renvoi et révocation : InvitationsController du socle). */
@Controller('invitations')
export class PendingInvitationsController {
  constructor(
    private readonly repository: PendingInvitationsRepository,
    private readonly sites: SitesService,
  ) {}

  @RequirePermission('users.user.invite')
  @Get()
  async list(
    @Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery,
  ): Promise<PaginatedResult<PendingInvitationDto>> {
    const { total, rows } = await this.repository.list({ q: query.q, ...skipTake(query) });
    const names = await this.sites.scopeNames(
      rows.filter((r) => r.scopeType === 'campus' && r.scopeId).map((r) => r.scopeId!),
      rows.filter((r) => r.scopeType === 'department' && r.scopeId).map((r) => r.scopeId!),
    );
    const now = Date.now();
    return paginated(
      rows.map((r) => ({
        id: r.id,
        email: r.email,
        roleName: r.role.name,
        scopeType: r.scopeType,
        scopeLabel: r.scopeId ? (names.get(r.scopeId) ?? null) : null,
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        expired: r.expiresAt.getTime() <= now,
      })),
      total,
      query,
    );
  }
}
