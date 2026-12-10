import { describe, expect, it } from 'vitest';
import { CrossTenantWriteError, MissingTenantContextError, scopeArgs } from '../tenant';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';

describe('scopeArgs', () => {
  it("ajoute l'établissement courant au filtre des lectures", () => {
    expect(scopeArgs('Role', 'findMany', { where: { code: 'x' } }, A)).toEqual({
      where: { code: 'x', institutionId: A },
    });
    expect(scopeArgs('Role', 'findUnique', { where: { id: '1' } }, A)).toEqual({
      where: { id: '1', institutionId: A },
    });
  });

  it("ne renvoie rien si l'on filtre explicitement sur un autre établissement", () => {
    const scoped = scopeArgs('Role', 'findMany', { where: { institutionId: B } }, A);
    expect(scoped.where).toEqual({ institutionId: A, AND: [{ institutionId: B }] });
  });

  it("ajoute l'établissement aux créations, y compris en masse", () => {
    expect(scopeArgs('Role', 'create', { data: { name: 'x' } }, A)).toEqual({
      data: { name: 'x', institutionId: A },
    });
    expect(scopeArgs('Role', 'createMany', { data: [{ name: 'x' }, { name: 'y' }] }, A)).toEqual({
      data: [
        { name: 'x', institutionId: A },
        { name: 'y', institutionId: A },
      ],
    });
  });

  it('refuse une création ou un déplacement vers un autre établissement', () => {
    expect(() => scopeArgs('Role', 'create', { data: { institutionId: B } }, A)).toThrow(
      CrossTenantWriteError,
    );
    expect(() =>
      scopeArgs('Role', 'update', { where: { id: '1' }, data: { institutionId: B } }, A),
    ).toThrow(CrossTenantWriteError);
    expect(() =>
      scopeArgs(
        'Role',
        'upsert',
        { where: { id: '1' }, create: {}, update: { institutionId: B } },
        A,
      ),
    ).toThrow(CrossTenantWriteError);
  });

  it('refuse toute lecture sans établissement courant', () => {
    expect(() => scopeArgs('Role', 'findMany', {}, null)).toThrow(MissingTenantContextError);
  });
});
