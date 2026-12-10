import { describe, expect, it } from 'vitest';
import { InvalidEnvironmentError, loadEnv } from './env';

const valid = {
  DATABASE_URL: 'postgresql://educore:secret@localhost:5432/educore',
  REDIS_URL: 'redis://localhost:6379',
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  FILES_ENCRYPTION_KEY: Buffer.alloc(32, 6).toString('base64'),
};

describe('loadEnv', () => {
  it('applique les valeurs par défaut', () => {
    const env = loadEnv(valid);
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.TRUST_PROXY).toBe(false);
  });

  it('convertit les types', () => {
    const env = loadEnv({ ...valid, PORT: '8080', TRUST_PROXY: 'true', NODE_ENV: 'production' });
    expect(env.PORT).toBe(8080);
    expect(env.TRUST_PROXY).toBe(true);
    expect(env.NODE_ENV).toBe('production');
  });

  it('refuse une configuration incomplète avec un message lisible', () => {
    expect(() => loadEnv({})).toThrow(InvalidEnvironmentError);
    try {
      loadEnv({ REDIS_URL: 'http://pas-redis' });
    } catch (error) {
      const problems = (error as InvalidEnvironmentError).problems.join('\n');
      expect(problems).toContain('DATABASE_URL');
      expect(problems).toContain('REDIS_URL');
      expect(problems).toContain('MFA_ENCRYPTION_KEY');
      expect(problems).toContain('FILES_ENCRYPTION_KEY');
    }
  });

  it('refuse une clé MFA de mauvaise longueur', () => {
    expect(() => loadEnv({ ...valid, MFA_ENCRYPTION_KEY: 'trop-courte' })).toThrow(
      /MFA_ENCRYPTION_KEY/,
    );
  });

  it('interdit de désactiver le MFA obligatoire en production', () => {
    expect(loadEnv({ ...valid, MFA_ENFORCED: 'false' }).MFA_ENFORCED).toBe(false);
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production', MFA_ENFORCED: 'false' })).toThrow(
      /MFA_ENFORCED/,
    );
    expect(loadEnv({ ...valid, NODE_ENV: 'production' }).MFA_ENFORCED).toBe(true);
  });

  it('applique les durées de session validées', () => {
    const env = loadEnv(valid);
    expect(env.SESSION_IDLE_HOURS).toBe(8);
    expect(env.SESSION_ABSOLUTE_DAYS).toBe(7);
  });
});
