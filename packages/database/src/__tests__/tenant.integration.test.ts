/**
 * Isolation des établissements sur une vraie base PostgreSQL (verrous 2 et 3 de D-06).
 * Base : DATABASE_URL_TEST (compte educore_app, soumis à la RLS) et DATABASE_URL_TEST_MIGRATIONS (propriétaire).
 * Les données sont créées avec des identifiants uniques : les tests peuvent tourner en parallèle sans vider la base.
 */
import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CrossTenantWriteError,
  MissingTenantContextError,
  runInTenantTransaction,
  PLATFORM_MODELS_WITH_INSTITUTION,
  TENANT_MODELS,
  withInstitution,
  withTenantIsolation,
} from '../tenant';

const appUrl = process.env.DATABASE_URL_TEST;
const ownerUrl = process.env.DATABASE_URL_TEST_MIGRATIONS;
if (!appUrl || !ownerUrl) {
  throw new Error(
    'DATABASE_URL_TEST et DATABASE_URL_TEST_MIGRATIONS sont obligatoires (voir .env.example).',
  );
}

const owner = new PrismaClient({ datasourceUrl: ownerUrl });
const appBase = new PrismaClient({ datasourceUrl: appUrl });
const app = withTenantIsolation(appBase);

let a: { institutionId: string; roleId: string };
let b: { institutionId: string; roleId: string };

async function makeInstitution(label: string) {
  const suffix = randomUUID().slice(0, 8);
  const institution = await owner.institution.create({
    data: { name: `${label} ${suffix}`, slug: `${label.toLowerCase()}-${suffix}` },
  });
  const role = await owner.role.create({
    data: { institutionId: institution.id, name: `Rôle ${label}`, code: `test_${label}` },
  });
  return { institutionId: institution.id, roleId: role.id };
}

beforeAll(async () => {
  a = await makeInstitution('A');
  b = await makeInstitution('B');
});

afterAll(async () => {
  await Promise.all([owner.$disconnect(), appBase.$disconnect()]);
});

describe('extension Prisma (verrou 2)', () => {
  it('refuse une requête sur un modèle d’établissement sans contexte', async () => {
    await expect(app.role.findMany()).rejects.toBeInstanceOf(MissingTenantContextError);
  });

  it('ne renvoie que les lignes de l’établissement courant', async () => {
    const roles = await withInstitution(a.institutionId, () => app.role.findMany());
    expect(roles.map((r) => r.id)).toContain(a.roleId);
    expect(roles.every((r) => r.institutionId === a.institutionId)).toBe(true);
  });

  it('ne trouve pas une ressource de B depuis A, même avec son identifiant', async () => {
    const found = await withInstitution(a.institutionId, () =>
      app.role.findUnique({ where: { id: b.roleId } }),
    );
    expect(found).toBeNull();
  });

  it('ne modifie ni ne supprime une ressource de B depuis A', async () => {
    await expect(
      withInstitution(a.institutionId, () =>
        app.role.update({ where: { id: b.roleId }, data: { name: 'piraté' } }),
      ),
    ).rejects.toMatchObject({ code: 'P2025' });
    const deleted = await withInstitution(a.institutionId, () =>
      app.role.deleteMany({ where: { id: b.roleId } }),
    );
    expect(deleted.count).toBe(0);
    const intact = await owner.role.findUniqueOrThrow({ where: { id: b.roleId } });
    expect(intact.name).toBe('Rôle B');
  });

  it('refuse de créer une ligne pour un autre établissement', async () => {
    await expect(
      withInstitution(a.institutionId, () =>
        app.role.create({ data: { institutionId: b.institutionId, name: 'intrus' } }),
      ),
    ).rejects.toBeInstanceOf(CrossTenantWriteError);
  });

  it('pose le contexte une seule fois dans une transaction interactive', async () => {
    const names = await withInstitution(a.institutionId, () =>
      runInTenantTransaction(app, async (tx) => {
        await tx.role.create({
          data: { institutionId: a.institutionId, name: `Tx ${randomUUID().slice(0, 6)}` },
        });
        return (await tx.role.findMany()).map((r) => r.institutionId);
      }),
    );
    expect(new Set(names)).toEqual(new Set([a.institutionId]));
  });

  it('déclare comme modèle d’établissement chaque modèle ayant un champ institutionId', () => {
    const withField = Prisma.dmmf.datamodel.models
      .filter((m) => m.fields.some((f) => f.name === 'institutionId'))
      .filter((m) => !PLATFORM_MODELS_WITH_INSTITUTION.includes(m.name))
      .map((m) => m.name)
      .sort();
    expect(withField).toEqual(Object.keys(TENANT_MODELS).sort());
  });
});

describe('Row Level Security PostgreSQL (verrou 3)', () => {
  it('bloque une requête SQL brute sans contexte : aucune ligne visible', async () => {
    const rows = await appBase.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM roles`;
    expect(Number(rows[0]?.n)).toBe(0);
  });

  it('bloque une insertion SQL brute sans contexte', async () => {
    await expect(
      appBase.$executeRaw`INSERT INTO roles (id, institution_id, name, updated_at)
        VALUES (gen_random_uuid(), ${a.institutionId}::uuid, 'brut', now())`,
    ).rejects.toThrow(/42501/);
  });

  it('ne montre que l’établissement posé par set_config, même en SQL brut', async () => {
    const [, rows] = await appBase.$transaction([
      appBase.$queryRaw`SELECT set_config('app.current_institution_id', ${a.institutionId}, true)`,
      appBase.$queryRaw<{ institution_id: string }[]>`SELECT institution_id FROM roles`,
    ]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.institution_id === a.institutionId)).toBe(true);
  });

  it("n'autorise que l'ajout dans le journal d'audit : ni modification ni suppression", async () => {
    await withInstitution(a.institutionId, () =>
      app.auditLog.createMany({ data: [{ action: 'test.write', entityType: 'test' }] }),
    );
    const [, updated, deleted] = await appBase.$transaction([
      appBase.$queryRaw`SELECT set_config('app.current_institution_id', ${a.institutionId}, true)`,
      appBase.$executeRaw`UPDATE audit_logs SET action = 'falsifié' WHERE action = 'test.write'`,
      appBase.$executeRaw`DELETE FROM audit_logs WHERE action = 'test.write'`,
    ]);
    expect(updated).toBe(0);
    expect(deleted).toBe(0);
  });

  it('expose aux étapes de connexion uniquement les fonctions d’accès contrôlé', async () => {
    const userId = (
      await owner.user.create({
        data: { email: `u-${randomUUID()}@test.local`, firstName: 'U', lastName: 'T' },
      })
    ).id;
    await owner.userInstitution.create({
      data: { institutionId: b.institutionId, userId, status: 'active' },
    });
    const memberships = await appBase.$queryRaw<{ institution_id: string }[]>`
      SELECT institution_id FROM educore_user_memberships(${userId}::uuid)`;
    expect(memberships.map((m) => m.institution_id)).toEqual([b.institutionId]);
  });
});
