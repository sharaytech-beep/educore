import { MissingTenantContextError } from '@educore/database';
import { describe, expect, it } from 'vitest';
import { toApiError } from './api-exception.filter';

describe('toApiError', () => {
  it('répond 403 NO_INSTITUTION, et non 500, sans établissement courant', () => {
    const { status, body } = toApiError(new MissingTenantContextError('Announcement', 'findMany'));
    expect(status).toBe(403);
    expect(body.error.code).toBe('NO_INSTITUTION');
  });

  it('masque toute autre erreur inattendue derrière une erreur interne', () => {
    const { status, body } = toApiError(new Error('détail technique'));
    expect(status).toBe(500);
    expect(body.error.message).not.toContain('détail technique');
  });
});
