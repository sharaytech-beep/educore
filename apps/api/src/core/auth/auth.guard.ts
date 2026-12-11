import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { User } from '@educore/database';
import { isPlatformPermission } from '@educore/permissions';
import { moduleOfPermission } from '@educore/shared';
import type { SessionState } from '@educore/validation';
import type { Request, Response } from 'express';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { requireContext, type RequestContext } from '../context/request-context';
import { ApiException } from '../errors/api-exception';
import { clearSessionCookie, readSessionToken } from './cookies';
import { ACCESS_KEY, STATES_KEY, type AccessRule } from './decorators';
import { PermissionService } from './permission.service';
import { SessionService, type SessionWithUser } from './session.service';

export interface AuthInfo {
  session: SessionWithUser;
  user: User;
  state: SessionState;
}

type AuthRequest = Request & { auth?: AuthInfo };

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const STATE_ERRORS: Record<Exclude<SessionState, 'active'>, { code: string; message: string }> = {
  mfa_setup_required: {
    code: 'MFA_SETUP_REQUIRED',
    message: 'Vous devez configurer la double authentification pour continuer.',
  },
  mfa_required: {
    code: 'MFA_REQUIRED',
    message: 'Saisissez votre code de double authentification pour continuer.',
  },
  password_change_required: {
    code: 'PASSWORD_CHANGE_REQUIRED',
    message: 'Vous devez changer votre mot de passe pour continuer.',
  },
};

/** Session de la requête, posée par AuthGuard (routes @Authenticated et @RequirePermission). */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthInfo => {
    const auth = ctx.switchToHttp().getRequest<AuthRequest>().auth;
    if (!auth) throw new Error('CurrentAuth utilisé sur une route sans session.');
    return auth;
  },
);

/**
 * Guard central, appliqué à toutes les routes (CLAUDE.md §5.2) :
 *  1. refuse une route qui ne déclare pas son niveau d'accès (fermé par défaut) ;
 *  2. refuse une requête d'écriture venant d'un autre site (contrôle de l'en-tête Origin) ;
 *  3. valide la session (cookie), son état (MFA, mot de passe à changer) ;
 *  4. établit l'établissement courant (membre actif, ou accès exceptionnel du Super Admin) ;
 *  5. vérifie la permission demandée.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);
  private readonly appOrigin: string;

  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly permissions: PermissionService,
    @Inject(ENV) env: Env,
  ) {
    this.appOrigin = new URL(env.APP_URL).origin;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_KEY, targets);
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const res = context.switchToHttp().getResponse<Response>();

    if (!rule) {
      this.logger.error(`Route sans déclaration d'accès : ${req.method} ${req.originalUrl}`);
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        "Vous n'avez pas la permission d'effectuer cette action.",
      );
    }

    const origin = req.get('origin');
    if (UNSAFE_METHODS.has(req.method) && origin && origin !== this.appOrigin) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'ORIGIN_REJECTED',
        'Requête refusée : origine non autorisée.',
      );
    }

    if (rule.kind === 'public') return true;

    const token = readSessionToken(req, this.sessions.secureCookies);
    if (!token) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Vous devez être connecté pour effectuer cette action.',
      );
    }
    const session = await this.sessions.resolve(token);
    if (!session) {
      clearSessionCookie(res, this.sessions.secureCookies);
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'SESSION_EXPIRED',
        'Votre session a expiré. Veuillez vous reconnecter.',
      );
    }

    const user = session.user;
    const ctx = requireContext();
    ctx.userId = user.id;
    ctx.sessionId = session.id;
    ctx.isPlatformAdmin = user.isPlatformAdmin;

    const state = await this.sessions.state(session, user);
    const allowed = this.reflector.getAllAndOverride<SessionState[] | undefined>(
      STATES_KEY,
      targets,
    ) ?? ['active'];
    if (!allowed.includes(state)) {
      const error =
        STATE_ERRORS[state as Exclude<SessionState, 'active'>] ?? STATE_ERRORS.mfa_required;
      throw new ApiException(HttpStatus.FORBIDDEN, error.code, error.message);
    }
    req.auth = { session, user, state };

    if (state === 'active') {
      await this.establishInstitution(ctx, session, user);
      if (ctx.institutionId)
        ctx.disabledModules = await this.permissions.disabledModules(ctx.institutionId);
      ctx.permissions = await this.permissions.resolve(ctx, user);
    } else {
      ctx.permissions = new Set();
    }

    if (rule.kind === 'permission') this.checkPermission(ctx, rule.permission);

    await this.sessions.touch(session);
    return true;
  }

  private async establishInstitution(
    ctx: RequestContext,
    session: SessionWithUser,
    user: User,
  ): Promise<void> {
    if (!session.activeInstitutionId) return;
    const access = await this.sessions.institutionAccess(user, session.activeInstitutionId);
    if (!access) {
      // Accès retiré, établissement suspendu ou accès exceptionnel expiré : la session n'a plus d'établissement actif.
      await this.sessions.setActiveInstitution(session.id, null);
      session.activeInstitutionId = null;
      return;
    }
    ctx.institutionId = access.id;
    ctx.access = access.access;
    ctx.academicYearId = session.activeAcademicYearId ?? undefined;
    ctx.campusId = session.activeCampusId ?? undefined;
  }

  private checkPermission(
    ctx: RequestContext,
    permission: Parameters<typeof isPlatformPermission>[0],
  ): void {
    if (!isPlatformPermission(permission) && !ctx.institutionId) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NO_ACTIVE_INSTITUTION',
        'Choisissez un établissement pour effectuer cette action.',
      );
    }
    const module = moduleOfPermission(permission);
    if (module && ctx.disabledModules?.has(module)) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'MODULE_DISABLED',
        "Ce module n'est pas activé pour votre établissement. Le directeur général peut l'activer dans les paramètres.",
      );
    }
    if (!ctx.permissions?.has(permission)) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        "Vous n'avez pas la permission d'effectuer cette action.",
      );
    }
  }
}
