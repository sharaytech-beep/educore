import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { hashPassword, verifyPassword, type User } from '@educore/database';
import type {
  InstitutionAccess,
  LoginInput,
  MeResponse,
  MySessionDto,
  UpdateUserInput,
} from '@educore/validation';
import { AuditService } from '../audit/audit.service';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { currentContext } from '../context/request-context';
import { ApiException } from '../errors/api-exception';
import { MailService } from '../mail/mail.service';
import { emailVerificationMail, passwordResetMail } from '../mail/templates';
import { AuthRepository } from './auth.repository';
import type { AuthInfo } from './auth.guard';
import { randomToken, sha256 } from './crypto';
import { computeLockout, formatWait, LOCKOUT_WINDOW_HOURS } from './lockout';
import { PermissionService } from './permission.service';
import { SessionService } from './session.service';

const IP_WINDOW_MS = 15 * 60_000;
const RESET_TTL_MS = 30 * 60_000;
const RESET_MAX_PER_HOUR = 3;
const EMAIL_VERIFICATION_TTL_MS = 48 * 3_600_000;

const INVALID_CREDENTIALS = new ApiException(
  HttpStatus.UNAUTHORIZED,
  'INVALID_CREDENTIALS',
  'Adresse e-mail ou mot de passe incorrect.',
);

export interface LoginResult {
  token: string;
  expires: Date;
  me: MeResponse;
  /** Session ouverte : sert à envoyer le code par e-mail quand le second facteur est exigé. */
  auth: AuthInfo;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHash?: Promise<string>;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly repository: AuthRepository,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly permissions: PermissionService,
  ) {}

  // ─── Connexion ───

  async login(input: LoginInput): Promise<LoginResult> {
    const now = new Date();
    const ip = currentContext().ip ?? null;

    if (ip) {
      const ipFailures = await this.repository.countIpFailures(
        ip,
        new Date(now.getTime() - IP_WINDOW_MS),
      );
      if (ipFailures >= this.env.LOGIN_IP_MAX_FAILURES) {
        throw new ApiException(
          HttpStatus.TOO_MANY_REQUESTS,
          'TOO_MANY_ATTEMPTS',
          'Trop de tentatives depuis cette adresse. Réessayez dans 15 minutes.',
        );
      }
    }

    await this.assertNotLocked(input.email, 'login', now);

    const user = await this.repository.findUserByEmail(input.email);
    // Même coût de calcul que le compte existe ou non : on ne révèle pas quels e-mails sont inscrits.
    const valid = user?.passwordHash
      ? await verifyPassword(user.passwordHash, input.password)
      : (await verifyPassword(await this.getDummyHash(), input.password)) && false;

    if (!user || !valid || user.status !== 'active' || user.deletedAt) {
      const reason = !user ? 'unknown_email' : !valid ? 'bad_password' : 'user_disabled';
      await this.repository.recordAttempt({ email: input.email, ip, success: false, reason });
      await this.audit.activity(
        'auth.login.failed',
        { email: input.email, reason },
        user?.id ?? null,
      );
      await this.assertNotLocked(input.email, 'login', new Date());
      throw INVALID_CREDENTIALS;
    }

    await this.repository.recordAttempt({ email: input.email, ip, success: true, reason: 'ok' });
    await this.repository.updateUser(user.id, { lastLoginAt: now });

    // Un seul établissement : il est choisi d'office. Plusieurs : l'utilisateur choisit après la connexion.
    const institutions = await this.sessions.accessibleInstitutions(user);
    const only =
      institutions.length === 1 && institutions[0]?.access === 'member' ? institutions[0].id : null;
    const { token, session } = await this.sessions.create(user.id, { activeInstitutionId: only });
    await this.audit.activity('auth.login.succeeded', { sessionId: session.id }, user.id);

    const state = await this.sessions.state(session, user);
    const auth: AuthInfo = { session: { ...session, user }, user, state };
    return {
      token,
      expires: session.absoluteExpiresAt,
      me: await this.buildMe(auth, institutions),
      auth,
    };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= hashPassword(randomToken());
    return this.dummyHash;
  }

  /** Refuse si le verrouillage progressif est actif pour cet e-mail (connexion ou saisie du code MFA). */
  async assertNotLocked(email: string, kind: 'login' | 'mfa', now: Date): Promise<void> {
    const since = new Date(now.getTime() - LOCKOUT_WINDOW_HOURS * 3_600_000);
    const attempts = await this.repository.recentAttempts(email, kind, since);
    const { lockedUntil } = computeLockout(attempts, now);
    if (lockedUntil) {
      throw new ApiException(
        HttpStatus.TOO_MANY_REQUESTS,
        'ACCOUNT_LOCKED',
        `Trop de tentatives incorrectes. Réessayez dans ${formatWait(lockedUntil, now)}.`,
      );
    }
  }

  async logout(auth: AuthInfo): Promise<void> {
    await this.sessions.revoke(auth.session.id, 'logout');
    await this.audit.activity('auth.logout', { sessionId: auth.session.id });
  }

  // ─── Mon compte ───

  /** Chacun corrige son propre nom (y compris un compte partagé entre établissements). */
  async updateProfile(auth: AuthInfo, input: UpdateUserInput): Promise<void> {
    const before = { firstName: auth.user.firstName, lastName: auth.user.lastName };
    await this.repository.updateUser(auth.user.id, input);
    await this.audit.activity('auth.profile_updated', { before, after: input });
  }

  // ─── Mes sessions (« Mon compte ») ───

  async mySessions(auth: AuthInfo): Promise<MySessionDto[]> {
    const rows = await this.repository.openSessions(auth.user.id);
    const ids = [
      ...new Set(rows.flatMap((s) => (s.activeInstitutionId ? [s.activeInstitutionId] : []))),
    ];
    const names = new Map(
      (await this.repository.institutionNames(ids)).map((i) => [i.id, i.name] as const),
    );
    return rows.map((s) => ({
      id: s.id,
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
      ip: s.ip,
      userAgent: s.userAgent,
      institutionName: s.activeInstitutionId ? (names.get(s.activeInstitutionId) ?? null) : null,
      current: s.id === auth.session.id,
    }));
  }

  /** Ferme une de ses sessions (un autre appareil) ; la session courante se ferme par la déconnexion. */
  async revokeMySession(auth: AuthInfo, sessionId: string): Promise<void> {
    if (sessionId === auth.session.id) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'CURRENT_SESSION',
        'Pour fermer la session de cet appareil, utilisez « Se déconnecter ».',
      );
    }
    const own = (await this.repository.openSessions(auth.user.id)).some((s) => s.id === sessionId);
    if (!own) throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Session introuvable.');
    await this.sessions.revoke(sessionId, 'revoked_by_user');
    await this.audit.activity('auth.session_revoked', { sessionId });
  }

  /** Ferme toutes ses autres sessions (appareil perdu, poste partagé oublié). */
  async revokeMyOtherSessions(auth: AuthInfo): Promise<number> {
    const result = await this.repository.revokeUserSessions(
      auth.user.id,
      'revoked_by_user',
      auth.session.id,
    );
    if (result.count > 0) {
      await this.audit.activity('auth.sessions_revoked', { count: result.count });
    }
    return result.count;
  }

  // ─── Profil de session ───

  async buildMe(auth: AuthInfo, institutions?: InstitutionAccess[]): Promise<MeResponse> {
    const { user, state, session } = auth;
    const list =
      state === 'active'
        ? (institutions ?? (await this.sessions.accessibleInstitutions(user)))
        : [];
    const ctx = currentContext();
    const activeId = ctx.institutionId ?? session.activeInstitutionId;
    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        isPlatformAdmin: user.isPlatformAdmin,
        // Code par e-mail exigé à chaque connexion (D-84) : session en attente du code, ou déjà validée par lui.
        mfaEnabled: state === 'mfa_required' || session.mfaVerifiedAt !== null,
        emailVerified: Boolean(user.emailVerifiedAt),
      },
      state,
      activeInstitution: state === 'active' ? (list.find((i) => i.id === activeId) ?? null) : null,
      institutions: list,
      permissions: [...(ctx.permissions ?? [])].sort(),
      disabledModules: [...(ctx.disabledModules ?? [])].sort(),
    };
  }

  /** Change l'établissement actif de la session (membre actif ou accès exceptionnel en cours). */
  async selectInstitution(auth: AuthInfo, institutionId: string): Promise<void> {
    const access = await this.sessions.institutionAccess(auth.user, institutionId);
    if (!access) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Établissement introuvable.');
    }
    await this.sessions.setActiveInstitution(auth.session.id, institutionId);
    const ctx = currentContext();
    ctx.institutionId = institutionId;
    ctx.access = access.access;
    ctx.permissions = await this.permissions.resolve(ctx, auth.user);
    if (access.access === 'exceptional') {
      await this.audit.log({
        action: 'platform.exceptional_access.entered',
        entity: 'institution',
        entityId: institutionId,
      });
    }
    await this.audit.activity('auth.institution.selected', {
      institutionId,
      access: access.access,
    });
  }

  // ─── Mots de passe ───

  /** Toujours la même réponse : on ne révèle pas si l'adresse a un compte. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(email);
    if (!user || user.status !== 'active' || user.deletedAt) return;
    const now = new Date();
    const recent = await this.repository.countRecentPasswordResets(
      user.id,
      new Date(now.getTime() - 3_600_000),
    );
    if (recent >= RESET_MAX_PER_HOUR) return;

    const token = randomToken();
    await this.repository.createPasswordReset({
      userId: user.id,
      tokenHash: sha256(token),
      expiresAt: new Date(now.getTime() + RESET_TTL_MS),
      ip: currentContext().ip ?? null,
    });
    const url = `${this.env.APP_URL}/reinitialiser-mot-de-passe?token=${token}`;
    try {
      await this.mail.send(passwordResetMail(user.email, url, user.firstName));
    } catch (error) {
      this.logger.error(
        `Envoi du lien de réinitialisation impossible : ${(error as Error).message}`,
      );
    }
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const reset = await this.repository.findPasswordReset(sha256(token));
    const invalid = new ApiException(
      HttpStatus.BAD_REQUEST,
      'TOKEN_INVALID',
      'Ce lien est invalide ou a expiré. Faites une nouvelle demande.',
    );
    if (!reset || reset.usedAt || reset.expiresAt <= new Date() || reset.user.status !== 'active')
      throw invalid;
    if (!(await this.repository.consumePasswordReset(reset.id))) throw invalid;

    await this.setPassword(reset.user, password, { emailVerified: true });
    // Toutes les sessions ouvertes sont fermées : celui qui connaissait l'ancien mot de passe est déconnecté.
    await this.sessions.revokeAllForUser(reset.userId, 'password_reset');
    await this.audit.log({
      action: 'auth.password.reset',
      entity: 'user',
      entityId: reset.userId,
      actorUserId: reset.userId,
      institutionId: null,
    });
  }

  /** Changement par l'utilisateur connecté. Renvoie le nouveau jeton de session (rotation). */
  async changePassword(
    auth: AuthInfo,
    currentPassword: string,
    newPassword: string,
  ): Promise<string> {
    const { user, session } = auth;
    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'INVALID_PASSWORD',
        'Le mot de passe actuel est incorrect.',
        [{ path: 'currentPassword', message: 'Le mot de passe actuel est incorrect.' }],
      );
    }
    await this.setPassword(user, newPassword);
    await this.sessions.revokeAllForUser(user.id, 'password_changed', session.id);
    await this.audit.log({ action: 'auth.password.changed', entity: 'user', entityId: user.id });
    return this.sessions.rotate(session.id);
  }

  private async setPassword(
    user: User,
    password: string,
    options: { emailVerified?: boolean } = {},
  ): Promise<void> {
    await this.repository.updateUser(user.id, {
      passwordHash: await hashPassword(password),
      passwordChangedAt: new Date(),
      mustChangePassword: false,
      ...(options.emailVerified && !user.emailVerifiedAt ? { emailVerifiedAt: new Date() } : {}),
    });
  }

  // ─── Vérification de l'adresse e-mail ───

  /**
   * Compte léger créé par une personne extérieure (candidat, module 06) : sans établissement ni rôle. Réponse
   * identique que l'adresse ait déjà un compte ou non (on ne révèle pas les comptes existants).
   * Renvoie l'utilisateur créé, ou null si l'adresse avait déjà un compte.
   */
  async registerAccount(input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }): Promise<User | null> {
    const email = input.email.trim().toLowerCase();
    if (await this.repository.findUserByEmail(email)) return null;
    const user = await this.repository.createUser({
      email,
      firstName: input.firstName,
      lastName: input.lastName,
      passwordHash: await hashPassword(input.password),
    });
    await this.audit.activity('auth.account_registered', { email }, user.id);
    await this.sendEmailVerification(user).catch((error: unknown) => {
      // Le compte existe : le candidat pourra redemander l'e-mail de confirmation depuis son espace.
      this.logger.warn(`Confirmation d'e-mail non envoyée : ${(error as Error).message}`);
    });
    return user;
  }

  /**
   * Compte candidat créé depuis le formulaire d'admission du site : sans mot de passe utilisable, avec un lien
   * (7 jours) pour le choisir. Le lien prouve aussi la possession de l'adresse. Adresse déjà connue : compte existant,
   * sans lien (le candidat se connecte comme d'habitude).
   */
  async provisionApplicant(
    input: {
      firstName: string;
      lastName: string;
      email: string;
    },
    nextPath: string,
  ): Promise<{ user: User; setupUrl: string | null }> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.repository.findUserByEmail(email);
    if (existing) return { user: existing, setupUrl: null };
    const user = await this.repository.createUser({
      email,
      firstName: input.firstName,
      lastName: input.lastName,
      passwordHash: await hashPassword(randomToken()),
    });
    await this.audit.activity('auth.account_registered', { email, via: 'admission_form' }, user.id);
    const token = randomToken();
    await this.repository.createPasswordReset({
      userId: user.id,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + 7 * 24 * 3_600_000),
      ip: currentContext().ip ?? null,
    });
    const next = encodeURIComponent(nextPath);
    return {
      user,
      setupUrl: `${this.env.APP_URL}/reinitialiser-mot-de-passe?token=${token}&suite=${next}`,
    };
  }

  async sendEmailVerification(user: User): Promise<void> {
    if (user.emailVerifiedAt) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'EMAIL_ALREADY_VERIFIED',
        'Votre adresse e-mail est déjà confirmée.',
      );
    }
    const token = randomToken();
    await this.repository.createEmailVerification({
      userId: user.id,
      email: user.email,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    });
    try {
      await this.mail.send(
        emailVerificationMail(
          user.email,
          `${this.env.APP_URL}/verifier-email?token=${token}`,
          user.firstName,
        ),
      );
    } catch (error) {
      this.logger.error(
        `Envoi de la vérification d'e-mail impossible : ${(error as Error).message}`,
      );
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'MAIL_UNAVAILABLE',
        "L'e-mail n'a pas pu être envoyé. Réessayez dans quelques instants.",
      );
    }
  }

  async verifyEmail(token: string): Promise<void> {
    const record = await this.repository.findEmailVerification(sha256(token));
    const invalid = new ApiException(
      HttpStatus.BAD_REQUEST,
      'TOKEN_INVALID',
      'Ce lien est invalide ou a expiré.',
    );
    if (!record || record.usedAt || record.expiresAt <= new Date()) throw invalid;
    const user = await this.repository.findUserById(record.userId);
    // L'adresse a pu changer depuis l'envoi du lien : on ne confirme que l'adresse à laquelle il a été envoyé.
    if (!user || user.email !== record.email) throw invalid;
    if (!(await this.repository.consumeEmailVerification(record.id))) throw invalid;
    await this.repository.updateUser(user.id, { emailVerifiedAt: new Date() });
    await this.audit.log({
      action: 'auth.email.verified',
      entity: 'user',
      entityId: user.id,
      actorUserId: user.id,
      institutionId: null,
    });
  }
}
