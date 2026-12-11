import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { PrismaService } from '../database/prisma.service';

/** Accès en base des comptes, sessions, tentatives, jetons et MFA (tables globales, hors RLS). */
@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.db;
  }

  // ─── Utilisateurs ───
  findUserByEmail(email: string) {
    return this.db.user.findUnique({ where: { email } });
  }

  createUser(data: { email: string; firstName: string; lastName: string; passwordHash: string }) {
    return this.db.user.create({ data });
  }

  findUserById(id: string) {
    return this.db.user.findUnique({ where: { id } });
  }

  updateUser(id: string, data: Prisma.UserUpdateInput) {
    return this.db.user.update({ where: { id }, data });
  }

  // ─── Sessions ───
  findSessionByTokenHash(tokenHash: string) {
    return this.db.userSession.findUnique({ where: { tokenHash }, include: { user: true } });
  }

  createSession(data: Prisma.UserSessionUncheckedCreateInput) {
    return this.db.userSession.create({ data });
  }

  updateSession(id: string, data: Prisma.UserSessionUpdateInput) {
    return this.db.userSession.update({ where: { id }, data });
  }

  revokeSession(id: string, reason: string) {
    return this.db.userSession.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  /** Sessions encore valides d'un utilisateur, la plus récemment utilisée d'abord. */
  openSessions(userId: string) {
    const now = new Date();
    return this.db.userSession.findMany({
      where: {
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
      },
      orderBy: { lastSeenAt: 'desc' },
    });
  }

  institutionNames(ids: string[]) {
    return this.db.institution.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
  }

  revokeUserSessions(userId: string, reason: string, exceptSessionId?: string) {
    return this.db.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  // ─── Tentatives ───
  recentAttempts(email: string, kind: 'login' | 'mfa', since: Date) {
    return this.db.loginAttempt.findMany({
      where: {
        email,
        createdAt: { gte: since },
        ...(kind === 'mfa'
          ? { reason: { startsWith: 'mfa' } }
          : { NOT: { reason: { startsWith: 'mfa' } } }),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { success: true, createdAt: true },
    });
  }

  countIpFailures(ip: string, since: Date) {
    return this.db.loginAttempt.count({ where: { ip, success: false, createdAt: { gte: since } } });
  }

  recordAttempt(data: { email: string; ip: string | null; success: boolean; reason: string }) {
    return this.db.loginAttempt.create({ data });
  }

  // ─── Mot de passe oublié ───
  createPasswordReset(data: Prisma.PasswordResetTokenUncheckedCreateInput) {
    return this.db.passwordResetToken.create({ data });
  }

  countRecentPasswordResets(userId: string, since: Date) {
    return this.db.passwordResetToken.count({ where: { userId, createdAt: { gte: since } } });
  }

  findPasswordReset(tokenHash: string) {
    return this.db.passwordResetToken.findUnique({ where: { tokenHash }, include: { user: true } });
  }

  /** Marque le jeton utilisé ; renvoie false s'il l'était déjà (deux requêtes simultanées). */
  async consumePasswordReset(id: string): Promise<boolean> {
    const result = await this.db.passwordResetToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return result.count === 1;
  }

  // ─── Vérification d'e-mail ───
  createEmailVerification(data: Prisma.EmailVerificationTokenUncheckedCreateInput) {
    return this.db.emailVerificationToken.create({ data });
  }

  findEmailVerification(tokenHash: string) {
    return this.db.emailVerificationToken.findUnique({ where: { tokenHash } });
  }

  async consumeEmailVerification(id: string): Promise<boolean> {
    const result = await this.db.emailVerificationToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return result.count === 1;
  }

  // ─── MFA ───
  async replaceRecoveryCodes(userId: string, codeHashes: string[]): Promise<void> {
    await this.db.$transaction([
      this.db.mfaRecoveryCode.deleteMany({ where: { userId } }),
      this.db.mfaRecoveryCode.createMany({
        data: codeHashes.map((codeHash) => ({ userId, codeHash })),
      }),
    ]);
  }

  async consumeRecoveryCode(userId: string, codeHash: string): Promise<boolean> {
    const result = await this.db.mfaRecoveryCode.updateMany({
      where: { userId, codeHash, usedAt: null },
      data: { usedAt: new Date() },
    });
    return result.count === 1;
  }

  countUnusedRecoveryCodes(userId: string) {
    return this.db.mfaRecoveryCode.count({ where: { userId, usedAt: null } });
  }

  /** Enregistre le pas TOTP utilisé seulement s'il est plus récent : un même code ne passe jamais deux fois. */
  async claimTotpStep(userId: string, step: number): Promise<boolean> {
    const result = await this.db.user.updateMany({
      where: { id: userId, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: BigInt(step) } }] },
      data: { mfaLastStep: BigInt(step) },
    });
    return result.count === 1;
  }
}
