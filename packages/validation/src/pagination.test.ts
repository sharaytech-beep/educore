import { describe, expect, it } from 'vitest';
import { listQuerySchema } from './pagination';

describe('listQuerySchema', () => {
  it('applique les valeurs par défaut', () => {
    expect(listQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('convertit les paramètres de la query string', () => {
    expect(
      listQuerySchema.parse({ page: '3', pageSize: '50', sort: '-createdAt,name', q: ' diop ' }),
    ).toEqual({
      page: 3,
      pageSize: 50,
      sort: '-createdAt,name',
      q: 'diop',
    });
  });

  it('refuse les valeurs hors limites ou dangereuses', () => {
    expect(listQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listQuerySchema.safeParse({ pageSize: '1000' }).success).toBe(false);
    expect(listQuerySchema.safeParse({ sort: 'name;DROP TABLE' }).success).toBe(false);
  });
});
