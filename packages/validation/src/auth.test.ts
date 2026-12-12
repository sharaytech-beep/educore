import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  createInvitationSchema,
  emailSchema,
  mfaVerifySchema,
  passwordSchema,
} from './auth';

describe('schémas d’authentification', () => {
  it('normalise les e-mails en minuscules', () => {
    expect(emailSchema.parse('  Awa.Diop@Exemple.SN ')).toBe('awa.diop@exemple.sn');
    expect(emailSchema.safeParse('pas-un-email').success).toBe(false);
  });

  it('applique la politique de mot de passe', () => {
    expect(passwordSchema.safeParse('court1').success).toBe(false);
    expect(passwordSchema.safeParse('sanschiffres').success).toBe(false);
    expect(passwordSchema.safeParse('1234567890').success).toBe(false);
    expect(passwordSchema.safeParse('Dakar-2026-ok').success).toBe(true);
  });

  it('refuse un nouveau mot de passe identique à l’ancien', () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: 'Dakar-2026-ok',
      newPassword: 'Dakar-2026-ok',
    });
    expect(r.success).toBe(false);
  });

  it('accepte uniquement un code de connexion à 6 chiffres (D-84)', () => {
    expect(mfaVerifySchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(mfaVerifySchema.safeParse({ code: ' 123456 ' }).success).toBe(true);
    expect(mfaVerifySchema.safeParse({ code: '12345' }).success).toBe(false);
    expect(mfaVerifySchema.safeParse({ code: '12345a' }).success).toBe(false);
    // Plus de codes de secours : l'application d'authentification a été retirée.
    expect(mfaVerifySchema.safeParse({ recoveryCode: 'abcde-12345' }).success).toBe(false);
  });

  it('exige une portée cohérente pour une invitation', () => {
    const base = { email: 'a@b.sn', roleId: '7b7f5c2e-1d3a-4a4b-9a8e-111111111111' };
    expect(createInvitationSchema.safeParse(base).success).toBe(true);
    expect(createInvitationSchema.safeParse({ ...base, scopeType: 'campus' }).success).toBe(false);
  });
});
