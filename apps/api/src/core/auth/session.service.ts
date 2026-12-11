import { Inject, Injectable } from '@nestjs/common';
import type { User, UserSession } from '@educore/database';
import type { InstitutionAccess, SessionState } from '@educore/validation';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { currentContext } from '../context/request-context';
import { AccessRepository } from './access.repository';
import { AuthRepository } from './auth.repository';
import { randomToken, sha256 } from './crypto';

/** Délai minimal entre deux mises à jour de « dernière activité » (évite une écriture à chaque requête). */
const TOUCH_INTERVAL_MS = 5 * 60_000;

export type SessionWithUser = UserSession & { user: User };

/**
 * Sessions en base (D-07) : jeton aléatoire dans un cookie httpOnly, empreinte SHA-256 en base,
 * expiration après inactivité (SESSION_IDLE_HOURS) et durée maximale (SESSION_ABSOLUTE_DAYS),
 * rotation du jeton à chaque élévation (MFA validé, mot de passe changé).
 */
@Injectable()
export class SessionService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly auth: AuthRepository,
    private readonly access: AccessRepository,
  ) {}

  get secureCookies(): boolean {
    return this.env.APP_URL.startsWith('https://');
  }

  private idleMs(): number {
    return this.env.SESSION_IDLE_HOURS * 3_600_000;
  }

  async create(
    userId: string,
    options: { activeInstitutionId?: string | null; mfaVerified?: boolean } = {},
  ): Promise<{ token: string; session: UserSession }> {
    const token = randomToken();
    const now = new Date();
    const absolute = new Date(now.getTime() + this.env.SESSION_ABSOLUTE_DAYS * 86_400_000);
    const idle = new Date(Math.min(now.getTime() + this.idleMs(), absolute.getTime()));
    const ctx = currentContext();
    const session = await this.auth.createSession({
      userId,
      tokenHash: sha256(token),
      activeInstitutionId: options.activeInstitutionId ?? null,
      mfaVerifiedAt: options.mfaVerified ? now : null,
      idleExpiresAt: idle,
      absoluteExpiresAt: absolute,
      ip: ctx.ip ?? null,
      userAgent: ctx.userAgent ?? null,
    });
    return { token, session };
  }

  /** Remplace le jeton d'une session (l'ancien cookie devient inutilisable). */
  async rotate(sessionId: string, data: { mfaVerifiedAt?: Date } = {}): Promise<string> {
    const token = randomToken();
    await this.auth.updateSession(sessionId, { tokenHash: sha256(token), ...data });
    return token;
  }

  /** Session valide pour ce jeton : non révoquée, non expirée, utilisateur actif. */
  async resolve(token: string): Promise<SessionWithUser | null> {
    const session = await this.auth.findSessionByTokenHash(sha256(token));
    if (!session) return null;
    const now = new Date();
    if (session.revokedAt) return null;
    if (session.idleExpiresAt <= now || session.absoluteExpiresAt <= now) {
      await this.auth.revokeSession(session.id, 'expired');
      return null;
    }
    if (session.user.status !== 'active' || session.user.deletedAt) {
      await this.auth.revokeSession(session.id, 'user_disabled');
      return null;
    }
    return session;
  }

  /** Prolonge la session active (dans la limite de sa durée maximale). */
  async touch(session: UserSession): Promise<void> {
    const now = Date.now();
    if (now - session.lastSeenAt.getTime() < TOUCH_INTERVAL_MS) return;
    const idle = new Date(Math.min(now + this.idleMs(), session.absoluteExpiresAt.getTime()));
    await this.auth.updateSession(session.id, { lastSeenAt: new Date(now), idleExpiresAt: idle });
  }

  /**
   * Le MFA est exigé si l'utilisateur l'a activé, est Super Admin ou a un rôle sensible.
   * Avec MFA_ENFORCED=false (développement uniquement), il n'est exigé que de ceux qui l'ont activé eux-mêmes.
   */
  async mfaRequired(user: User): Promise<boolean> {
    if (user.mfaEnabledAt) return true;
    if (!this.env.MFA_ENFORCED) return false;
    if (user.isPlatformAdmin) return true;
    return this.access.hasSensitiveRole(user.id);
  }

  async state(session: UserSession, user: User): Promise<SessionState> {
    if (!session.mfaVerifiedAt && (await this.mfaRequired(user))) {
      return user.mfaEnabledAt ? 'mfa_required' : 'mfa_setup_required';
    }
    if (user.mustChangePassword) return 'password_change_required';
    return 'active';
  }

  /** Établissements accessibles : ceux dont l'utilisateur est membre actif, et ses accès exceptionnels en cours. */
  async accessibleInstitutions(user: User): Promise<InstitutionAccess[]> {
    const memberships = (await this.access.memberships(user.id)).filter(
      (m) => m.status === 'active',
    );
    const list: InstitutionAccess[] = memberships.map((m) => ({
      id: m.institutionId,
      name: m.name,
      slug: m.slug,
      access: 'member',
      logoUrl: imageUrl('logo', m.logoFileId),
      emblemUrl: imageUrl('emblem', m.emblemFileId),
      brand: { primary: m.brandPrimaryColor, accent: m.brandAccentColor },
    }));
    if (user.isPlatformAdmin) {
      const grants = await this.access.activeExceptionalAccess(user.id);
      const others = grants.filter((g) => !list.some((i) => i.id === g.institutionId));
      const institutions = await this.access.findInstitutions(others.map((g) => g.institutionId));
      for (const grant of others) {
        const institution = institutions.find((i) => i.id === grant.institutionId);
        if (!institution) continue;
        list.push({
          id: institution.id,
          name: institution.name,
          slug: institution.slug,
          access: 'exceptional',
          logoUrl: imageUrl('logo', institution.logoFileId),
          emblemUrl: imageUrl('emblem', institution.emblemFileId),
          brand: { primary: institution.brandPrimaryColor, accent: institution.brandAccentColor },
          expiresAt: grant.expiresAt.toISOString(),
        });
      }
    }
    return list;
  }

  async institutionAccess(user: User, institutionId: string): Promise<InstitutionAccess | null> {
    return (await this.accessibleInstitutions(user)).find((i) => i.id === institutionId) ?? null;
  }

  /** Changer d'établissement oublie l'année choisie : elle appartenait à l'établissement précédent. */
  async setActiveInstitution(sessionId: string, institutionId: string | null): Promise<void> {
    await this.auth.updateSession(sessionId, {
      activeInstitutionId: institutionId,
      activeAcademicYearId: null,
      activeCampusId: null,
    });
  }

  /** Campus choisi dans le header (null = tous les campus). */
  async setActiveCampus(sessionId: string, campusId: string | null): Promise<void> {
    await this.auth.updateSession(sessionId, { activeCampusId: campusId });
  }

  /** Année académique choisie dans le header (l'appelant a vérifié qu'elle appartient à l'établissement actif). */
  async setActiveAcademicYear(sessionId: string, academicYearId: string | null): Promise<void> {
    await this.auth.updateSession(sessionId, { activeAcademicYearId: academicYearId });
  }

  revoke(sessionId: string, reason: string) {
    return this.auth.revokeSession(sessionId, reason);
  }

  revokeAllForUser(userId: string, reason: string, exceptSessionId?: string) {
    return this.auth.revokeUserSessions(userId, reason, exceptSessionId);
  }
}

/** Logo ou emblème servi par l'API pour l'établissement ACTIF de la session (?v= change à chaque nouveau fichier). */
function imageUrl(kind: 'logo' | 'emblem', fileId: string | null): string | null {
  return fileId ? `/api/v1/institution/${kind}?v=${fileId}` : null;
}
