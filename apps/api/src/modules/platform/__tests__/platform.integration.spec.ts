/**
 * Console du Super Admin (module 19, prompt 19 « Tests ») sur PostgreSQL : routes réservées au Super Admin,
 * création d'un établissement avec invitation du directeur, offres et limites appliquées côté serveur, modules hors
 * offre fermés, suspension, paiements d'abonnement annulés (jamais supprimés), scénario 8 (désactiver la
 * Bibliothèque sans perte de données) et accès exceptionnel (le Super Admin ne lit rien sans lui).
 */
import type { INestApplication } from '@nestjs/common';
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
let A: Inst;
let superAdmin: Agent;
let dgA: Agent;
let regA: Agent;
const ids: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const today = () => new Date().toISOString().slice(0, 10);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('PlatA');
  superAdmin = await signIn(app, fx, await fx.user('pl-sa', { platformAdmin: true, mfa: true }));
  dgA = await signIn(
    app,
    fx,
    await fx.user('pl-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  regA = await signIn(app, fx, await fx.user('pl-reg', role(A, 'registrar')));
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('console du Super Admin', () => {
  it('est fermée aux utilisateurs des établissements, même au directeur', async () => {
    for (const path of ['stats', 'institutions', 'plans', 'modules', 'security-logs']) {
      expect((await dgA.get(`/api/v1/platform/${path}`)).status).toBe(403);
    }
    expect(
      (await dgA.post('/api/v1/platform/institutions').send({ name: 'X', directorEmail: 'x@x.sn' }))
        .status,
    ).toBe(403);
  });

  it('crée un établissement et invite son directeur', async () => {
    const email = fx.email('pl-directeur');
    const res = await superAdmin
      .post('/api/v1/platform/institutions')
      .send({ name: `Institut Plateforme ${fx.run}`, directorEmail: email });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.invitationSent).toBe(true);
    ids.created = res.body.id;
    expect(mail.sent.some((m) => m.to === email)).toBe(true);

    const detail = await superAdmin.get(`/api/v1/platform/institutions/${ids.created}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({ status: 'active', subscription: null, limits: null });
    expect(detail.body.directors).toEqual([expect.objectContaining({ email })]);
    // Sans abonnement, tous les modules sont permis (D-85).
    expect(detail.body.modules.every((m: { inPlan: boolean | null }) => m.inPlan === null)).toBe(
      true,
    );

    const duplicate = await superAdmin
      .post('/api/v1/platform/institutions')
      .send({ name: `Institut Plateforme ${fx.run}`, directorEmail: email });
    expect(duplicate.status).toBe(409);

    const list = await superAdmin.get(`/api/v1/platform/institutions?q=${fx.run}`);
    expect(list.body.data.map((i: { id: string }) => i.id)).toEqual(
      expect.arrayContaining([ids.created, A.id]),
    );
  });

  it('les statistiques ne contiennent que des volumes agrégés', async () => {
    const res = await superAdmin.get('/api/v1/platform/stats');
    expect(res.status).toBe(200);
    expect(res.body.institutions.total).toBeGreaterThanOrEqual(2);
    expect(res.body.health.database).toBe('ok');
    expect(JSON.stringify(res.body)).not.toContain(fx.email('pl-dga'));
    // Tableau de bord : 12 mois consécutifs, cumul croissant, établissements les plus grands d'abord.
    expect(res.body.growth).toHaveLength(12);
    expect(res.body.revenue).toHaveLength(12);
    const counts = res.body.growth.map((g: { institutions: number }) => g.institutions);
    expect(counts).toEqual([...counts].sort((x: number, y: number) => x - y));
    expect(counts.at(-1)).toBe(res.body.institutions.total);
    const sizes = res.body.studentsByInstitution.map((r: { students: number }) => r.students);
    expect(sizes).toEqual([...sizes].sort((x: number, y: number) => y - x));
    expect(res.body.studentsByInstitution.length).toBeLessThanOrEqual(8);
    expect(Array.isArray(res.body.recentSecurity)).toBe(true);
  });
});

describe('offres et limites', () => {
  it('crée une offre et refuse un code en double', async () => {
    const plan = {
      code: `starter-${fx.run}`,
      name: `Starter ${fx.run}`,
      monthlyPrice: 50000,
      yearlyPrice: 500000,
      maxStudents: 500,
      maxCampuses: 1,
      maxUsers: null,
      maxStorageMb: null,
      modules: ['academics', 'students', 'library'],
    };
    const res = await superAdmin.post('/api/v1/platform/plans').send(plan);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    ids.plan = res.body.id;
    expect((await superAdmin.post('/api/v1/platform/plans').send(plan)).status).toBe(409);
    expect(
      (await superAdmin.post('/api/v1/platform/plans').send({ ...plan, monthlyPrice: 10.5 }))
        .status,
    ).toBe(400);
  });

  it('un module hors de l’offre est fermé ; la limite de campus est appliquée avec un message clair', async () => {
    const sub = await superAdmin
      .post(`/api/v1/platform/institutions/${A.id}/subscriptions`)
      .send({ planId: ids.plan, startsOn: today() });
    expect(sub.status, JSON.stringify(sub.body)).toBe(201);
    ids.subscription = sub.body.id;

    const blocked = await dgA.get('/api/v1/invoices');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('MODULE_DISABLED');
    expect((await dgA.get('/api/v1/library/resources')).status).toBe(200);

    const modules = await dgA.get('/api/v1/institution/modules');
    const finance = modules.body.find((m: { code: string }) => m.code === 'finance');
    expect(finance.inPlan).toBe(false);

    expect((await dgA.post('/api/v1/campuses').send({ code: 'DKR', name: 'Dakar' })).status).toBe(
      201,
    );
    const second = await dgA.post('/api/v1/campuses').send({ code: 'THS', name: 'Thiès' });
    expect(second.status).toBe(403);
    expect(second.body.error.code).toBe('PLAN_LIMIT_REACHED');
    expect(second.body.error.message).toContain('1 campus');
  });

  it('un module à la carte s’ajoute à l’offre', async () => {
    const res = await superAdmin
      .patch(`/api/v1/platform/institutions/${A.id}/subscriptions/${ids.subscription}`)
      .send({ extraModules: ['finance'] });
    expect(res.status).toBe(204);
    expect((await dgA.get('/api/v1/invoices')).status).toBe(200);
  });

  it('un paiement d’abonnement s’annule avec un motif, il n’est jamais supprimé', async () => {
    const pay = await superAdmin
      .post(`/api/v1/platform/institutions/${A.id}/subscriptions/${ids.subscription}/payments`)
      .send({ amount: 500000, paidOn: today(), method: 'wave', externalRef: 'WV-1' });
    expect(pay.status, JSON.stringify(pay.body)).toBe(201);
    expect(pay.body.reference).toBeTruthy();

    const cancelPath = `/api/v1/platform/institutions/${A.id}/subscription-payments/${pay.body.id}/cancel`;
    expect((await superAdmin.post(cancelPath).send({ reason: 'x' })).status).toBe(400);
    expect((await superAdmin.post(cancelPath).send({ reason: 'Saisie en double' })).status).toBe(
      204,
    );

    const detail = await superAdmin.get(`/api/v1/platform/institutions/${A.id}`);
    const sub = detail.body.subscriptions.find((s: { id: string }) => s.id === ids.subscription);
    expect(sub.paidTotal).toBe(0);
    expect(sub.payments[0]).toMatchObject({ amount: 500000, cancelReason: 'Saisie en double' });
  });

  it('sans abonnement en cours, l’établissement retrouve tous ses modules', async () => {
    const res = await superAdmin
      .patch(`/api/v1/platform/institutions/${A.id}/subscriptions/${ids.subscription}`)
      .send({ status: 'cancelled' });
    expect(res.status).toBe(204);
    expect((await dgA.get('/api/v1/schedules')).status).toBe(200);
    expect((await dgA.post('/api/v1/campuses').send({ code: 'THS', name: 'Thiès' })).status).toBe(
      201,
    );
  });
});

describe('scénario 8 : désactiver la Bibliothèque sans perte de données', () => {
  it('les autres modules fonctionnent, la réactivation retrouve les ressources intactes', async () => {
    const book = await dgA
      .post('/api/v1/library/resources')
      .field('title', 'Guide des soins infirmiers')
      .field('category', 'Soins')
      .field('kind', 'file')
      .attach('file', PDF, 'guide.pdf');
    expect(book.status, JSON.stringify(book.body)).toBe(201);

    const off = await superAdmin
      .patch(`/api/v1/platform/institutions/${A.id}/modules/library`)
      .send({ enabled: false });
    expect(off.status).toBe(204);
    expect((await dgA.get('/api/v1/library/resources')).status).toBe(403);
    expect((await dgA.get('/api/v1/campuses')).status).toBe(200);
    expect((await regA.get('/api/v1/students')).status).toBe(200);
    expect(await fx.owner.libraryResource.count({ where: { id: book.body.id } })).toBe(1);

    expect(
      (
        await superAdmin
          .patch(`/api/v1/platform/institutions/${A.id}/modules/library`)
          .send({ enabled: true })
      ).status,
    ).toBe(204);
    const again = await dgA.get(`/api/v1/library/resources/${book.body.id}`);
    expect(again.status).toBe(200);
    expect(again.body.title).toBe('Guide des soins infirmiers');
  });

  it('refuse de désactiver un module dont un autre module actif dépend', async () => {
    const res = await superAdmin
      .patch(`/api/v1/platform/institutions/${A.id}/modules/grades`)
      .send({ enabled: false });
    expect(res.status).toBe(409);
  });
});

describe('suspension', () => {
  it('plus personne n’entre dans un établissement suspendu ; la réactivation rend l’accès', async () => {
    const path = `/api/v1/platform/institutions/${ids.created}`;
    expect((await superAdmin.post(`${path}/suspend`).send({ reason: 'bref' })).status).toBe(400);
    expect(
      (await superAdmin.post(`${path}/suspend`).send({ reason: 'Abonnement impayé' })).status,
    ).toBe(204);
    expect((await superAdmin.get(path)).body.status).toBe('suspended');

    // La suspension de A coupe l'accès de son directeur.
    await superAdmin
      .post(`/api/v1/platform/institutions/${A.id}/suspend`)
      .send({ reason: 'Test de suspension' });
    expect((await dgA.get('/api/v1/campuses')).status).toBe(403);
    await superAdmin.post(`/api/v1/platform/institutions/${A.id}/reactivate`);
    expect((await dgA.post('/api/v1/auth/institution').send({ institutionId: A.id })).status).toBe(
      200,
    );
    expect((await dgA.get('/api/v1/campuses')).status).toBe(200);

    const logs = await superAdmin.get('/api/v1/platform/security-logs?q=platform.institution');
    expect(logs.status).toBe(200);
    expect(logs.body.data.map((r: { action: string }) => r.action)).toEqual(
      expect.arrayContaining([
        'platform.institution.suspended',
        'platform.institution.reactivated',
      ]),
    );
  });
});

describe('accès exceptionnel', () => {
  it('le Super Admin ne lit aucune donnée d’un établissement sans accès exceptionnel', async () => {
    const select = await superAdmin.post('/api/v1/auth/institution').send({ institutionId: A.id });
    expect(select.status).not.toBe(200);
    expect((await superAdmin.get('/api/v1/students')).status).toBe(403);
  });

  it('avec un accès motivé : lecture seule, signalé et révocable par la direction', async () => {
    const grant = await superAdmin
      .post('/api/v1/platform/exceptional-access')
      .send({ institutionId: A.id, reason: 'Ticket 42 : erreur de calcul', durationMinutes: 60 });
    expect(grant.status, JSON.stringify(grant.body)).toBe(201);
    expect(mail.sent.some((m) => m.to === fx.email('pl-dga'))).toBe(true);

    expect(
      (await superAdmin.post('/api/v1/auth/institution').send({ institutionId: A.id })).status,
    ).toBe(200);
    expect((await superAdmin.get('/api/v1/students')).status).toBe(200);
    expect(
      (await superAdmin.post('/api/v1/campuses').send({ code: 'SA', name: 'Interdit' })).status,
    ).toBe(403);

    const list = await dgA.get('/api/v1/exceptional-access');
    expect(list.status).toBe(200);
    expect(list.body.data[0]).toMatchObject({
      reason: 'Ticket 42 : erreur de calcul',
      active: true,
    });
    expect((await regA.get('/api/v1/exceptional-access')).status).toBe(403);

    expect((await dgA.post(`/api/v1/exceptional-access/${grant.body.id}/revoke`)).status).toBe(204);
    expect((await superAdmin.get('/api/v1/students')).status).toBe(403);
  });
});
