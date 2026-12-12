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
