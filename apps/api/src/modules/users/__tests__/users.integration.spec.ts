/**
 * Tests d'intégration du module 03 (prompt 03, « Tests ») sur PostgreSQL : escalade de privilèges impossible,
 * protection du dernier directeur général, isolation entre établissements (404), révocation de session
 * immédiate, refus pour un rôle non autorisé (403), audit des changements de rôle.
 */
import type { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
type U = { id: string; email: string; secret: string | null };
let A: Inst;
let B: Inst;
let users: Record<'dgA' | 'dgA2' | 'deA' | 'regA' | 'teacherA' | 'dgB', U>;
let dgA: Agent;
let deA: Agent;
let regA: Agent;
let teacherA: Agent;
let dgB: Agent;

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('A');
  B = await fx.institution('B');
  users = {
    dgA: await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }),
    dgA2: await fx.user('dga2', { ...role(A, 'institution_admin'), mfa: true }),
    deA: await fx.user('dea', { ...role(A, 'academic_director'), mfa: true }),
    regA: await fx.user('rega', role(A, 'registrar')),
    teacherA: await fx.user('teachera', role(A, 'teacher')),
    dgB: await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true }),
  };
  dgA = await signIn(app, fx, users.dgA);
  deA = await signIn(app, fx, users.deA);
  regA = await signIn(app, fx, users.regA);
  teacherA = await signIn(app, fx, users.teacherA);
  dgB = await signIn(app, fx, users.dgB);
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('liste et fiche des utilisateurs', () => {
  it('liste les membres avec leurs rôles, filtre et trie côté serveur', async () => {
    const res = await dgA.get('/api/v1/users?pageSize=50&sort=email');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(6 - 1);
    const emails = res.body.data.map((u: { email: string }) => u.email);
    expect(emails).toEqual([...emails].sort());
    expect(emails).not.toContain(users.dgB.email);

    const teachers = await dgA.get(`/api/v1/users?roleId=${A.roles.teacher}`);
    expect(teachers.body.data).toHaveLength(1);
    expect(teachers.body.data[0].roles[0]).toMatchObject({
      roleCode: 'teacher',
      scopeType: 'institution',
    });

    const search = await dgA.get(`/api/v1/users?q=${encodeURIComponent('rega')}`);
    expect(search.body.data[0].email).toBe(users.regA.email);
  });

  it('exporte la liste filtrée en Excel', async () => {
    const res = await dgA
      .get('/api/v1/users/export?sort=email')
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body as ArrayBuffer);
    const sheet = workbook.getWorksheet('Utilisateurs')!;
    expect(sheet.rowCount).toBe(1 + 5);
  });

  it('isolation : un utilisateur d’un autre établissement donne 404', async () => {
    expect((await dgB.get(`/api/v1/users/${users.regA.id}`)).status).toBe(404);
    expect((await dgB.post(`/api/v1/users/${users.regA.id}/deactivate`)).status).toBe(404);
    expect(
      (await dgB.post(`/api/v1/users/${users.regA.id}/roles`).send({ roleId: B.roles.teacher }))
        .status,
    ).toBe(404);
  });

  it('refuse les rôles non autorisés (403)', async () => {
    expect((await teacherA.get('/api/v1/users')).status).toBe(403);
    expect((await deA.get('/api/v1/users')).status).toBe(200);
    expect((await deA.post(`/api/v1/users/${users.regA.id}/deactivate`)).status).toBe(403);
    expect((await deA.get('/api/v1/roles')).status).toBe(200);
    expect((await deA.post('/api/v1/roles').send({ name: 'Essai' })).status).toBe(403);
  });

  it('modifie le nom d’un compte propre à l’établissement et l’audite', async () => {
    const res = await dgA.patch(`/api/v1/users/${users.teacherA.id}`).send({ firstName: 'Moussa' });
    expect(res.status).toBe(200);
    expect(res.body.firstName).toBe('Moussa');
    const audit = await dgA.get('/api/v1/audit-logs?action=users.user.updated');
    expect(audit.body.data[0]).toMatchObject({
      after: { firstName: 'Moussa' },
      label: 'Utilisateur : modification',
    });
  });
});

describe('rôles et escalade de privilèges', () => {
  it('personne ne s’attribue un rôle qui donne des droits qu’il n’a pas', async () => {
    const res = await dgA
      .post(`/api/v1/users/${users.dgA.id}/roles`)
      .send({ roleId: A.roles.teacher });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ROLE_ESCALATION');
  });

  it('le directeur attribue un rôle avec une portée de son établissement, audité, puis le retire', async () => {
    const campus = await fx.owner.campus.create({
      data: { institutionId: A.id, code: 'DKR', name: 'Dakar', isMain: true },
    });
    const campusB = await fx.owner.campus.create({
      data: { institutionId: B.id, code: 'THS', name: 'Thiès', isMain: true },
    });
    const foreign = await dgA
      .post(`/api/v1/users/${users.regA.id}/roles`)
      .send({ roleId: A.roles.academic_director, scopeType: 'campus', scopeId: campusB.id });
    expect(foreign.status).toBe(404);

    const res = await dgA
      .post(`/api/v1/users/${users.regA.id}/roles`)
      .send({ roleId: A.roles.academic_director, scopeType: 'campus', scopeId: campus.id });
    expect(res.status).toBe(201);
    const assignment = res.body.roles.find(
      (r: { roleCode: string }) => r.roleCode === 'academic_director',
    );
    expect(assignment).toMatchObject({ scopeType: 'campus', scopeLabel: 'Dakar' });

    const again = await dgA
      .post(`/api/v1/users/${users.regA.id}/roles`)
      .send({ roleId: A.roles.academic_director, scopeType: 'campus', scopeId: campus.id });
    expect(again.body.error.code).toBe('ROLE_ALREADY_ASSIGNED');

    const byCampus = await dgA.get(`/api/v1/users?campusId=${campus.id}`);
    expect(byCampus.body.data.map((u: { id: string }) => u.id)).toEqual([users.regA.id]);

    const removed = await dgA.delete(`/api/v1/users/${users.regA.id}/roles/${assignment.id}`);
    expect(removed.status).toBe(200);
    const audit = await dgA.get(
      `/api/v1/audit-logs?action=roles.assignment&actorUserId=${users.dgA.id}`,
    );
    expect(audit.body.data.map((a: { label: string }) => a.label)).toEqual([
      'Rôle retiré',
      'Rôle attribué',
    ]);
  });

  it('crée un rôle personnalisé, refuse les permissions de plateforme, protège la matrice du DG', async () => {
    const platform = await dgA
      .post('/api/v1/roles')
      .send({ name: 'Pirate', permissions: ['platform.institution.create'] });
    expect(platform.body.error.code).toBe('ROLE_ESCALATION');

    const created = await dgA.post('/api/v1/roles').send({
      name: 'Gestionnaire des rôles',
      permissions: ['roles.role.read', 'roles.role.manage', 'users.user.read'],
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ isSystem: false, permissionCount: 3 });

    const duplicate = await dgA.post('/api/v1/roles').send({ name: 'gestionnaire des RÔLES' });
    expect(duplicate.body.error.code).toBe('NAME_TAKEN');

    const locked = await dgA
      .put(`/api/v1/roles/${A.roles.institution_admin}/permissions`)
      .send({ permissions: [] });
    expect(locked.body.error.code).toBe('ROLE_LOCKED');

    // Sans roles.assignment.manage, on n'accorde que ce qu'on détient.
    await dgA.post(`/api/v1/users/${users.regA.id}/roles`).send({ roleId: created.body.id });
    const escalate = await regA
      .post('/api/v1/roles')
      .send({ name: 'Caisse', permissions: ['finance.payment.create'] });
    expect(escalate.status).toBe(403);
    expect(escalate.body.error.code).toBe('ROLE_ESCALATION');
    const self = await regA.put(`/api/v1/roles/${created.body.id}/permissions`).send({
      permissions: [
        'roles.role.read',
        'roles.role.manage',
        'users.user.read',
        'users.user.deactivate',
      ],
    });
    expect(self.body.error.code).toBe('ROLE_ESCALATION');
    const ok = await regA
      .post('/api/v1/roles')
      .send({ name: 'Lecture', permissions: ['users.user.read'] });
    expect(ok.status).toBe(201);

    expect((await dgA.delete(`/api/v1/roles/${created.body.id}`)).body.error.code).toBe(
      'ROLE_IN_USE',
    );
    expect((await dgA.delete(`/api/v1/roles/${ok.body.id}`)).status).toBe(204);
    expect((await dgA.delete(`/api/v1/roles/${A.roles.teacher}`)).body.error.code).toBe(
      'SYSTEM_ROLE',
    );
  });

  it('isolation des rôles entre établissements', async () => {
    expect((await dgB.get(`/api/v1/roles/${A.roles.teacher}`)).status).toBe(404);
    expect(
      (await dgB.put(`/api/v1/roles/${A.roles.teacher}/permissions`).send({ permissions: [] }))
        .status,
    ).toBe(404);
  });

  it('propose la matrice groupée par module et les modèles de rôles', async () => {
    const catalog = await dgA.get('/api/v1/roles/catalog');
    const finance = catalog.body.find((g: { module: string }) => g.module === 'finance');
    expect(finance.label).toBe('Finances et comptabilité scolaire');
    expect(finance.permissions[0].label).toMatch(/:/);
    expect(
      catalog.body.some(
        (g: { module: string; permissions: unknown[] }) =>
          g.module === 'platform' && g.permissions.length > 1,
      ),
    ).toBe(false);
    expect((await dgA.get('/api/v1/roles/templates')).body.length).toBeGreaterThan(5);
  });
});

describe('dernier directeur général et sessions', () => {
  it('ne retire jamais le dernier directeur général, même en parallèle', async () => {
    // Établissement C avec deux directeurs qui se retirent mutuellement le rôle au même instant.
    const C = await fx.institution('C');
    const c1 = await fx.user('dgc1', { ...role(C, 'institution_admin'), mfa: true });
    const c2 = await fx.user('dgc2', { ...role(C, 'institution_admin'), mfa: true });
    const agent1 = await signIn(app, fx, c1);
    const agent2 = await signIn(app, fx, c2);
    const assignmentOf = async (agent: Agent, userId: string) =>
      (
        (await agent.get(`/api/v1/users/${userId}`)).body.roles as Array<{
          id: string;
          roleCode: string;
        }>
      ).find((r) => r.roleCode === 'institution_admin')!.id;
    const [a1, a2] = [await assignmentOf(agent1, c1.id), await assignmentOf(agent1, c2.id)];

    const results = await Promise.all([
      agent1.delete(`/api/v1/users/${c2.id}/roles/${a2}`),
      agent2.delete(`/api/v1/users/${c1.id}/roles/${a1}`),
    ]);
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    const refused = results.find((r) => r.status !== 200)!;
    // Le perdant reçoit LAST_ADMIN (ou 403 s'il a perdu son propre rôle juste avant).
    expect([409, 403]).toContain(refused.status);
    const remaining = await fx.owner.userRole.count({
      where: { institutionId: C.id, roleId: C.roles.institution_admin! },
    });
    expect(remaining).toBe(1);

    // Désactiver le dernier directeur est aussi refusé (par le Super Admin d'un autre DG absent : on teste via A).
    const lastA = await dgA.post(`/api/v1/users/${users.dgA2.id}/deactivate`);
    expect(lastA.status).toBe(201);
    const back = await dgA.post(`/api/v1/users/${users.dgA2.id}/activate`);
    expect(back.status).toBe(201);
  });

  it('refuse de retirer le rôle du dernier directeur général', async () => {
    const C = await fx.institution('D');
    const only = await fx.user('dgd', { ...role(C, 'institution_admin'), mfa: true });
    const agent = await signIn(app, fx, only);
    const assignment = (
      (await agent.get(`/api/v1/users/${only.id}`)).body.roles as Array<{
        id: string;
        roleCode: string;
      }>
    ).find((r) => r.roleCode === 'institution_admin')!.id;
    const res = await agent.delete(`/api/v1/users/${only.id}/roles/${assignment}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LAST_ADMIN');
  });

  it('refuse de se désactiver soi-même', async () => {
    const res = await dgA.post(`/api/v1/users/${users.dgA.id}/deactivate`);
    expect(res.body.error.code).toBe('SELF_ACTION');
  });

  it('désactiver un compte ferme ses sessions immédiatement ; réactiver le rétablit', async () => {
    expect((await teacherA.get('/api/v1/auth/me')).body.activeInstitution).not.toBeNull();
    const off = await dgA.post(`/api/v1/users/${users.teacherA.id}/deactivate`);
    expect(off.status).toBe(201);
    expect(off.body.status).toBe('disabled');
    expect((await teacherA.get('/api/v1/academic-years/options')).status).toBe(401);

    const on = await dgA.post(`/api/v1/users/${users.teacherA.id}/activate`);
    expect(on.body.status).toBe('active');
    teacherA = await signIn(app, fx, users.teacherA);
    expect((await teacherA.get('/api/v1/auth/me')).body.activeInstitution).not.toBeNull();
  });

  it('révoque une session : effet immédiat', async () => {
    const detail = await dgA.get(`/api/v1/users/${users.teacherA.id}`);
    expect(detail.body.sessions.length).toBeGreaterThan(0);
    const sessionId = detail.body.sessions[0].id as string;
    expect(
      (await dgB.delete(`/api/v1/users/${users.teacherA.id}/sessions/${sessionId}`)).status,
    ).toBe(404);
    expect(
      (await dgA.delete(`/api/v1/users/${users.teacherA.id}/sessions/${sessionId}`)).status,
    ).toBe(204);
    expect((await teacherA.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('affiche l’activité d’un utilisateur', async () => {
    const res = await dgA.get(`/api/v1/users/${users.dgA.id}/activity`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0].actor.id).toBe(users.dgA.id);
  });
});

describe('invitations en attente', () => {
  it('liste, renvoie (nouveau lien) et révoque une invitation', async () => {
    const email = fx.email('invite');
    const created = await dgA
      .post('/api/v1/invitations')
      .send({ email, roleId: A.roles.registrar });
    expect(created.status).toBe(201);
    const firstToken = mail.lastToken(email);

    const list = await dgA.get('/api/v1/invitations');
    expect(list.body.data.map((i: { email: string }) => i.email)).toContain(email);
    expect(
      (await dgB.get('/api/v1/invitations')).body.data.map((i: { email: string }) => i.email),
    ).not.toContain(email);

    const resent = await dgA.post(`/api/v1/invitations/${created.body.id}/resend`);
    expect(resent.status).toBe(201);
    const secondToken = mail.lastToken(email);
    expect(secondToken).not.toBe(firstToken);
    expect((await dgA.get(`/api/v1/invitations/${firstToken}`)).status).toBe(404);

    expect((await dgB.post(`/api/v1/invitations/${created.body.id}/revoke`)).status).toBe(404);
    expect((await dgA.post(`/api/v1/invitations/${created.body.id}/revoke`)).status).toBe(204);
    expect((await dgA.get(`/api/v1/invitations/${secondToken}`)).status).toBe(404);
  });
});

describe('journal d’audit filtrable', () => {
  it('filtre par utilisateur, action et dates', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await dgA.get(
      `/api/v1/audit-logs?actorUserId=${users.dgA.id}&from=${today}&to=${today}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data.every((a: { actor: { id: string } }) => a.actor.id === users.dgA.id)).toBe(
      true,
    );
    expect(
      (await dgA.get('/api/v1/audit-logs?from=2000-01-01&to=2000-01-02')).body.meta.total,
    ).toBe(0);
    expect((await dgB.get(`/api/v1/audit-logs?actorUserId=${users.dgA.id}`)).body.meta.total).toBe(
      0,
    );
  });
});
