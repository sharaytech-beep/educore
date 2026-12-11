import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaActivateSchema,
  mfaVerifySchema,
  resetPasswordSchema,
  selectInstitutionSchema,
  updateUserSchema,
  verifyEmailSchema,
  type MeResponse,
  type MySessionDto,
  type UpdateUserInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';
import { CurrentAuth, type AuthInfo } from './auth.guard';
import { AuthService } from './auth.service';
import { clearSessionCookie, setSessionCookie } from './cookies';
import { AllowSessionStates, Authenticated, Public } from './decorators';
import { MfaService } from './mfa.service';
import { SessionService } from './session.service';

const ALL_STATES = [
  'mfa_setup_required',
  'mfa_required',
  'password_change_required',
  'active',
] as const;

/** Authentification : /api/v1/auth/… (voir API.md). */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly mfa: MfaService,
    private readonly sessions: SessionService,
  ) {}

  private setCookie(res: Response, token: string, auth: AuthInfo): void {
    setSessionCookie(res, token, auth.session.absoluteExpiresAt, this.sessions.secureCookies);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: z.infer<typeof loginSchema>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeResponse> {
    const result = await this.auth.login(body);
    setSessionCookie(res, result.token, result.expires, this.sessions.secureCookies);
    return result.me;
  }

  @Authenticated()
  @AllowSessionStates(...ALL_STATES)
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @CurrentAuth() auth: AuthInfo,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(auth);
    clearSessionCookie(res, this.sessions.secureCookies);
  }

  @Authenticated()
  @AllowSessionStates(...ALL_STATES)
  @Get('me')
  me(@CurrentAuth() auth: AuthInfo): Promise<MeResponse> {
    return this.auth.buildMe(auth);
  }

  @Authenticated()
  @Patch('profile')
  async updateProfile(
    @CurrentAuth() auth: AuthInfo,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserInput,
  ): Promise<MeResponse> {
    await this.auth.updateProfile(auth, body);
    return this.auth.buildMe({ ...auth, user: { ...auth.user, ...body } });
  }

  @Authenticated()
  @Get('sessions')
  mySessions(@CurrentAuth() auth: AuthInfo): Promise<MySessionDto[]> {
    return this.auth.mySessions(auth);
  }

  @Authenticated()
  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  revokeMySession(
    @CurrentAuth() auth: AuthInfo,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.auth.revokeMySession(auth, id);
  }

  @Authenticated()
  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  async revokeMyOtherSessions(@CurrentAuth() auth: AuthInfo): Promise<{ revoked: number }> {
    return { revoked: await this.auth.revokeMyOtherSessions(auth) };
  }

  @Authenticated()
  @Post('institution')
  @HttpCode(HttpStatus.OK)
  async selectInstitution(
    @CurrentAuth() auth: AuthInfo,
    @Body(new ZodValidationPipe(selectInstitutionSchema))
    body: z.infer<typeof selectInstitutionSchema>,
  ): Promise<MeResponse> {
    await this.auth.selectInstitution(auth, body.institutionId);
    return this.auth.buildMe(auth);
  }

  // ─── MFA ───

  @Authenticated()
  @AllowSessionStates('mfa_setup_required', 'active')
  @Post('mfa/setup')
  @HttpCode(HttpStatus.OK)
  mfaSetup(@CurrentAuth() auth: AuthInfo) {
    return this.mfa.setup(auth);
  }

  @Authenticated()
  @AllowSessionStates('mfa_setup_required', 'active')
  @Post('mfa/activate')
  @HttpCode(HttpStatus.OK)
  async mfaActivate(
    @CurrentAuth() auth: AuthInfo,
    @Body(new ZodValidationPipe(mfaActivateSchema)) body: z.infer<typeof mfaActivateSchema>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ recoveryCodes: string[] }> {
    const { token, recoveryCodes } = await this.mfa.activate(auth, body.code);
    this.setCookie(res, token, auth);
    return { recoveryCodes };
  }

  @Authenticated()
  @AllowSessionStates('mfa_required')
  @Post('mfa/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  async mfaVerify(
    @CurrentAuth() auth: AuthInfo,
    @Body(new ZodValidationPipe(mfaVerifySchema)) body: z.infer<typeof mfaVerifySchema>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    this.setCookie(res, await this.mfa.verify(auth, body), auth);
  }

  // ─── Mots de passe ───

  @Public()
  @Post('password/forgot')
  @HttpCode(HttpStatus.NO_CONTENT)
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: z.infer<typeof forgotPasswordSchema>,
  ): Promise<void> {
    await this.auth.forgotPassword(body.email);
  }

  @Public()
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: z.infer<typeof resetPasswordSchema>,
  ): Promise<void> {
    await this.auth.resetPassword(body.token, body.password);
  }

  @Authenticated()
  @AllowSessionStates('password_change_required', 'active')
  @Post('password/change')
  @HttpCode(HttpStatus.NO_CONTENT)
  async changePassword(
    @CurrentAuth() auth: AuthInfo,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: z.infer<typeof changePasswordSchema>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    this.setCookie(
      res,
      await this.auth.changePassword(auth, body.currentPassword, body.newPassword),
      auth,
    );
  }

  // ─── Adresse e-mail ───

  @Authenticated()
  @Post('email/verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  async sendVerification(@CurrentAuth() auth: AuthInfo): Promise<void> {
    await this.auth.sendEmailVerification(auth.user);
  }

  @Public()
  @Post('email/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verifyEmail(
    @Body(new ZodValidationPipe(verifyEmailSchema)) body: z.infer<typeof verifyEmailSchema>,
  ): Promise<void> {
    await this.auth.verifyEmail(body.token);
  }
}
