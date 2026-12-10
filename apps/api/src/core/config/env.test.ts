import { describe, expect, it } from 'vitest';
import { InvalidEnvironmentError, loadEnv } from './env';

const valid = {
  DATABASE_URL: 'postgresql://educore:secret@localhost:5432/educore',
  REDIS_URL: 'redis://localhost:6379',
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
    }
  });
});
