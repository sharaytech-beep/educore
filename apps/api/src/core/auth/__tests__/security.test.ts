import { describe, expect, it } from 'vitest';
import { parseCookies } from '../cookies';
import {
  decryptSecret,
  encryptSecret,
  normalizeRecoveryCode,
  randomRecoveryCode,
  randomToken,
  sha256,
} from '../crypto';
import { computeLockout, formatWait } from '../lockout';
import { base32Decode, base32Encode, otpauthUri, totpAt, verifyTotp } from '../totp';

describe('jetons et chiffrement', () => {
  it('génère des jetons longs et uniques, stockés sous forme d’empreinte', () => {
    const token = randomToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(token);
    expect(sha256(token)).toHaveLength(64);
  });

  it('chiffre et déchiffre un secret ; une altération est détectée', () => {
    const key = Buffer.alloc(32, 3);
    const encrypted = encryptSecret('JBSWY3DPEHPK3PXP', key);
    expect(encrypted).not.toContain('JBSWY3DPEHPK3PXP');
    expect(decryptSecret(encrypted, key)).toBe('JBSWY3DPEHPK3PXP');
    const parts = encrypted.split('.');
    parts[3] = Buffer.from('autre chose').toString('base64url');
    expect(() => decryptSecret(parts.join('.'), key)).toThrow();
    expect(() => decryptSecret(encrypted, Buffer.alloc(32, 4))).toThrow();
  });

  it('produit des codes de secours lisibles et normalisables', () => {
    const code = randomRecoveryCode();
    expect(code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    expect(normalizeRecoveryCode(code.toLowerCase())).toBe(code.replace('-', ''));
  });
});

describe('TOTP (RFC 6238)', () => {
  // Vecteurs de test de la RFC 6238, annexe B (SHA-1, secret ASCII « 12345678901234567890 »).
  const rfcSecret = Buffer.from('12345678901234567890');
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ])('à t=%i donne %s', (seconds, expected) => {
    expect(totpAt(rfcSecret, Math.floor(seconds / 30), 8)).toBe(expected);
  });

  it('encode et décode le base32', () => {
    expect(base32Encode(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(base32Decode('MZXW6YTBOI').toString()).toBe('foobar');
  });

  it('accepte le code courant et ±30 s, refuse un code rejoué', () => {
    const secret = base32Encode(rfcSecret);
    const now = new Date(1234567890 * 1000);
    const step = Math.floor(1234567890 / 30);
    const code = totpAt(rfcSecret, step);
    expect(verifyTotp(secret, code, now, null)).toBe(step);
    expect(verifyTotp(secret, totpAt(rfcSecret, step - 1), now, null)).toBe(step - 1);
    expect(verifyTotp(secret, totpAt(rfcSecret, step - 2), now, null)).toBeNull();
    expect(verifyTotp(secret, code, now, step)).toBeNull();
  });

  it('construit une URI otpauth', () => {
    expect(otpauthUri('ABC', 'awa@ecole.sn')).toBe(
      'otpauth://totp/EDUCORE%3Aawa%40ecole.sn?secret=ABC&issuer=EDUCORE&algorithm=SHA1&digits=6&period=30',
    );
  });
});

describe('verrouillage progressif', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  const failures = (n: number, minutesAgo = 0) =>
    Array.from({ length: n }, () => ({
      success: false,
      createdAt: new Date(now.getTime() - minutesAgo * 60_000),
    }));

  it('ne verrouille pas avant 5 échecs', () => {
    expect(computeLockout(failures(4), now).lockedUntil).toBeNull();
  });

  it('verrouille 15 minutes après 5 échecs, puis 1 h après 10, puis 24 h après 15', () => {
    expect(computeLockout(failures(5), now).lockedUntil).toEqual(
      new Date(now.getTime() + 15 * 60_000),
    );
    expect(computeLockout(failures(10), now).lockedUntil).toEqual(
      new Date(now.getTime() + 60 * 60_000),
    );
    expect(computeLockout(failures(15), now).lockedUntil).toEqual(
      new Date(now.getTime() + 24 * 60 * 60_000),
    );
  });

  it('lève le verrou une fois la durée écoulée', () => {
    expect(computeLockout(failures(5, 16), now).lockedUntil).toBeNull();
  });

  it('remet le compteur à zéro après un succès', () => {
    const attempts = [...failures(2), { success: true, createdAt: now }, ...failures(10)];
    expect(computeLockout(attempts, now)).toEqual({ consecutiveFailures: 2, lockedUntil: null });
  });

  it('formate la durée d’attente en français', () => {
    expect(formatWait(new Date(now.getTime() + 15 * 60_000), now)).toBe('15 minutes');
    expect(formatWait(new Date(now.getTime() + 60 * 60_000), now)).toBe('1 heure');
  });
});

describe('cookies', () => {
  it('lit les cookies de l’en-tête', () => {
    expect(parseCookies('a=1; educore_session=abc%3D; b')).toEqual({
      a: '1',
      educore_session: 'abc=',
    });
  });
});
