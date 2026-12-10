import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { MfaVerifyInput } from '@educore/validation';
import { toDataURL } from 'qrcode';
import { AuditService } from '../audit/audit.service';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { currentContext } from '../context/request-context';
import { ApiException } from '../errors/api-exception';
import { AuthRepository } from './auth.repository';
import type { AuthInfo } from './auth.guard';
import { AuthService } from './auth.service';
import {
  decryptSecret,
  encryptSecret,
  normalizeRecoveryCode,
  randomRecoveryCode,
  sha256,
} from './crypto';
import { SessionService } from './session.service';
import { generateTotpSecret, otpauthUri, verifyTotp } from './totp';

const RECOVERY_CODE_COUNT = 10;

const INVALID_CODE = new ApiException(
  HttpStatus.BAD_REQUEST,
  'MFA_CODE_INVALID',
  'Code incorrect ou expiré.',
  [{ path: 'code', message: 'Code incorrect ou expiré.' }],
);

/**
 * Double authentification TOTP (CLAUDE.md §3) : obligatoire pour le Super Admin et les rôles sensibles.
 * Le secret est chiffré en base (AES-256-GCM) ; dix codes de secours à usage unique sont remis à l'activation.
 */
@Injectable()
export class MfaService {
  private readonly key: Buffer;

  constructor(
    @Inject(ENV) env: Env,
    private readonly repository: AuthRepository,
    private readonly sessions: SessionService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {
    this.key = Buffer.from(env.MFA_ENCRYPTION_KEY, 'base64');
  }

  /** Prépare un nouveau secret (pas encore actif) et renvoie de quoi l'enregistrer dans l'application. */
  async setup(
    auth: AuthInfo,
  ): Promise<{ secret: string; otpauthUri: string; qrCodeDataUrl: string }> {
    if (auth.user.mfaEnabledAt) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'MFA_ALREADY_ENABLED',
        'La double authentification est déjà activée.',
      );
    }
    const secret = generateTotpSecret();
    await this.repository.updateUser(auth.user.id, {
      mfaSecretEnc: encryptSecret(secret, this.key),
      mfaLastStep: null,
    });
    const uri = otpauthUri(secret, auth.user.email);
    return {
      secret,
      otpauthUri: uri,
      qrCodeDataUrl: await toDataURL(uri, { margin: 1, width: 220 }),
    };
  }

  /** Active le MFA après la saisie d'un premier code valide. Renvoie les codes de secours (affichés une seule fois). */
  async activate(
    auth: AuthInfo,
    code: string,
  ): Promise<{ token: string; recoveryCodes: string[] }> {
    const { user, session } = auth;
    if (user.mfaEnabledAt) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'MFA_ALREADY_ENABLED',
        'La double authentification est déjà activée.',
      );
    }
    if (!user.mfaSecretEnc) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'MFA_SETUP_MISSING',
        'Commencez par configurer la double authentification.',
      );
    }
    const step = verifyTotp(decryptSecret(user.mfaSecretEnc, this.key), code, new Date(), null);
    if (step === null || !(await this.repository.claimTotpStep(user.id, step))) throw INVALID_CODE;

    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, randomRecoveryCode);
    await this.repository.replaceRecoveryCodes(
      user.id,
      recoveryCodes.map((c) => sha256(normalizeRecoveryCode(c))),
    );
    await this.repository.updateUser(user.id, { mfaEnabledAt: new Date() });
    const token = await this.sessions.rotate(session.id, { mfaVerifiedAt: new Date() });
    await this.audit.log({ action: 'auth.mfa.enabled', entity: 'user', entityId: user.id });
    return { token, recoveryCodes };
  }

  /** Valide le second facteur d'une session (code TOTP ou code de secours). Renvoie le nouveau jeton de session. */
  async verify(auth: AuthInfo, input: MfaVerifyInput): Promise<string> {
    const { user, session } = auth;
    if (!user.mfaEnabledAt || !user.mfaSecretEnc) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'MFA_NOT_ENABLED',
        "La double authentification n'est pas encore configurée.",
      );
    }
    await this.auth.assertNotLocked(user.email, 'mfa', new Date());
    const ip = currentContext().ip ?? null;

    let ok = false;
    let usedRecoveryCode = false;
    if ('code' in input) {
      const step = verifyTotp(
        decryptSecret(user.mfaSecretEnc, this.key),
        input.code,
        new Date(),
        null,
      );
      ok = step !== null && (await this.repository.claimTotpStep(user.id, step));
    } else {
      ok = await this.repository.consumeRecoveryCode(
        user.id,
        sha256(normalizeRecoveryCode(input.recoveryCode)),
      );
      usedRecoveryCode = ok;
    }

    await this.repository.recordAttempt({
      email: user.email,
      ip,
      success: ok,
      reason: ok ? 'mfa_ok' : 'mfa_failed',
    });
    if (!ok) {
      await this.audit.activity('auth.mfa.failed', { sessionId: session.id });
      await this.auth.assertNotLocked(user.email, 'mfa', new Date());
      throw INVALID_CODE;
    }

    const token = await this.sessions.rotate(session.id, { mfaVerifiedAt: new Date() });
    if (usedRecoveryCode) {
      const remaining = await this.repository.countUnusedRecoveryCodes(user.id);
      await this.audit.log({
        action: 'auth.mfa.recovery_code_used',
        entity: 'user',
        entityId: user.id,
        after: { remaining },
      });
    } else {
      await this.audit.activity('auth.mfa.verified', { sessionId: session.id });
    }
    return token;
  }
}
