import { randomInt, timingSafeEqual } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { MfaCodeSentDto, MfaVerifyInput } from '@educore/validation';
import { AuditService } from '../audit/audit.service';
import { currentContext } from '../context/request-context';
import { ApiException } from '../errors/api-exception';
import { MailService } from '../mail/mail.service';
import { loginCodeMail } from '../mail/templates';
import { AuthRepository } from './auth.repository';
import type { AuthInfo } from './auth.guard';
import { AuthService } from './auth.service';
import { sha256 } from './crypto';
import { SessionService } from './session.service';

/** Validité du code, délai avant d'en redemander un, essais permis sur un même code (D-84). */
export const CODE_TTL_MINUTES = 10;
export const RESEND_AFTER_SECONDS = 60;
export const MAX_CODE_ATTEMPTS = 5;

const INVALID_CODE = new ApiException(
  HttpStatus.BAD_REQUEST,
  'MFA_CODE_INVALID',
  'Code incorrect ou expiré.',
  [{ path: 'code', message: 'Code incorrect ou expiré.' }],
);

/** Empreinte du code, liée à la session : un code volé ne sert pas dans une autre session. */
export function codeHash(sessionId: string, code: string): string {
  return sha256(`${sessionId}:${code}`);
}

/** « togbe@gmail.com » → « to***@gmail.com ». */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

/**
 * Double authentification par code envoyé par e-mail (D-84, remplace l'application TOTP) : obligatoire pour le
 * Super Admin et les rôles sensibles. Le code (6 chiffres) n'est jamais stocké en clair : seule son empreinte,
 * liée à la session, est gardée 10 minutes, avec 5 essais au plus. Le verrouillage progressif du compte s'applique
 * aussi aux codes faux.
 */
@Injectable()
export class MfaService {
  private readonly logger = new Logger(MfaService.name);

  constructor(
    private readonly repository: AuthRepository,
    private readonly sessions: SessionService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  /** Envoie un nouveau code à l'adresse du compte (le précédent ne sert plus). */
  async sendCode(auth: AuthInfo, now = new Date()): Promise<MfaCodeSentDto> {
    const { user, session } = auth;
    const sentAt = session.mfaCodeSentAt;
    if (sentAt && now.getTime() - sentAt.getTime() < RESEND_AFTER_SECONDS * 1000) {
      const resendAfter = new Date(sentAt.getTime() + RESEND_AFTER_SECONDS * 1000);
      throw new ApiException(
        HttpStatus.TOO_MANY_REQUESTS,
        'MFA_CODE_TOO_SOON',
        'Un code vient d’être envoyé. Patientez une minute avant d’en demander un autre.',
        [{ path: 'resendAfter', message: resendAfter.toISOString() }],
      );
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(now.getTime() + CODE_TTL_MINUTES * 60_000);
    await this.repository.updateSession(session.id, {
      mfaCodeHash: codeHash(session.id, code),
      mfaCodeExpiresAt: expiresAt,
      mfaCodeSentAt: now,
      mfaCodeAttempts: 0,
    });
    try {
      await this.mail.send(loginCodeMail(user.email, code, CODE_TTL_MINUTES, user.firstName));
    } catch (error) {
      this.logger.error(`Code de connexion non envoyé : ${(error as Error).message}`);
      await this.repository.updateSession(session.id, {
        mfaCodeHash: null,
        mfaCodeExpiresAt: null,
        mfaCodeSentAt: null,
      });
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'MFA_CODE_NOT_SENT',
        'Le code n’a pas pu être envoyé par e-mail. Réessayez dans quelques instants ou prévenez l’administrateur.',
      );
    }
    await this.audit.activity('auth.mfa.code_sent', { sessionId: session.id });
    return {
      sentTo: maskEmail(user.email),
      expiresAt: expiresAt.toISOString(),
      resendAfter: new Date(now.getTime() + RESEND_AFTER_SECONDS * 1000).toISOString(),
    };
  }

  /** Valide le code saisi. Renvoie le nouveau jeton de session (le jeton change après le second facteur). */
  async verify(auth: AuthInfo, input: MfaVerifyInput, now = new Date()): Promise<string> {
    const { user, session } = auth;
    await this.auth.assertNotLocked(user.email, 'mfa', now);
    const ip = currentContext().ip ?? null;

    const live =
      session.mfaCodeHash !== null &&
      session.mfaCodeExpiresAt !== null &&
      session.mfaCodeExpiresAt.getTime() > now.getTime() &&
      session.mfaCodeAttempts < MAX_CODE_ATTEMPTS;
    const expected = Buffer.from(session.mfaCodeHash ?? '', 'hex');
    const given = Buffer.from(codeHash(session.id, input.code), 'hex');
    const ok = live && expected.length === given.length && timingSafeEqual(expected, given);

    await this.repository.recordAttempt({
      email: user.email,
      ip,
      success: ok,
      reason: ok ? 'mfa_ok' : 'mfa_failed',
    });
    if (!ok) {
      if (live) {
        const attempts = session.mfaCodeAttempts + 1;
        // Au cinquième essai faux, le code est détruit : il faut en demander un nouveau.
        await this.repository.updateSession(
          session.id,
          attempts >= MAX_CODE_ATTEMPTS
            ? { mfaCodeAttempts: attempts, mfaCodeHash: null, mfaCodeExpiresAt: null }
            : { mfaCodeAttempts: attempts },
        );
      }
      await this.audit.activity('auth.mfa.failed', { sessionId: session.id });
      await this.auth.assertNotLocked(user.email, 'mfa', new Date());
      throw INVALID_CODE;
    }

    await this.repository.updateSession(session.id, {
      mfaCodeHash: null,
      mfaCodeExpiresAt: null,
      mfaCodeAttempts: 0,
    });
    const token = await this.sessions.rotate(session.id, { mfaVerifiedAt: now });
    await this.audit.activity('auth.mfa.verified', { sessionId: session.id });
    return token;
  }
}
