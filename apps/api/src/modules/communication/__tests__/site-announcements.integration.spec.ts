/**
 * Bandeau d'annonces du site public (D-92), sur PostgreSQL : gestion par la direction et la scolarité, lecture
 * publique sans session (seulement les annonces actives et dans leur période, dans l'ordre), validation des liens et
 * des dates, permissions, isolation des établissements, module Communication désactivé.
 */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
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
let B: Inst;
let dgA: Agent;
let scoA: Agent;
let profA: Agent;
let dgB: Agent;
let slugA: string;
const ids: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const publicList = () =>
  request(app.getHttpServer()).get(`/api/v1/public/site/${slugA}/announcements`);

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('SiteA');
  B = await fx.institution('SiteB');
  slugA = `sitea-${fx.run}`;
  dgA = await signIn(
    app,
    fx,
    await fx.user('si-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  scoA = await signIn(app, fx, await fx.user('si-sco', role(A, 'registrar')));
  profA = await signIn(app, fx, await fx.user('si-prof', role(A, 'teacher')));
  dgB = await signIn(
    app,
    fx,
    await fx.user('si-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('bandeau du site public', () => {
  it('la direction crée des annonces, numérotées à la suite', async () => {
    const first = await dgA.post('/api/v1/communication/site-announcements').send({
      text: 'Rentrée le 5 octobre',
      textEn: 'Classes start on 5 October',
      href: '/admission',
    });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ position: 10, active: true, visibleToday: true });
    const second = await scoA
      .post('/api/v1/communication/site-announcements')
      .send({ text: 'Campus Dakar : +221 33 820 10 96', href: 'tel:+221338201096' });
    expect(second.status).toBe(201);
    expect(second.body.position).toBe(20);
    const future = await dgA
      .post('/api/v1/communication/site-announcements')
      .send({ text: 'Portes ouvertes', startsOn: day(5), endsOn: day(6) });
    expect(future.body.visibleToday).toBe(false);
    const paused = await dgA
      .post('/api/v1/communication/site-announcements')
      .send({ text: 'Annonce en pause', active: false });
    Object.assign(ids, {
      first: first.body.id,
      second: second.body.id,
      future: future.body.id,
      paused: paused.body.id,
    });
  });

  it('le site lit sans session les annonces visibles aujourd’hui, dans l’ordre, texte, version anglaise et lien seulement', async () => {
    const res = await publicList();
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { text: 'Rentrée le 5 octobre', textEn: 'Classes start on 5 October', href: '/admission' },
      { text: 'Campus Dakar : +221 33 820 10 96', textEn: null, href: 'tel:+221338201096' },
    ]);
  });

  it('modifier l’ordre et la période change le bandeau', async () => {
    const moved = await dgA
      .put(`/api/v1/communication/site-announcements/${ids.second}`)
      .send({ text: 'Campus Dakar : +221 33 820 10 96', href: 'tel:+221338201096', position: 5 });
    expect(moved.status).toBe(200);
    await dgA
      .put(`/api/v1/communication/site-announcements/${ids.future}`)
      .send({ text: 'Portes ouvertes', startsOn: day(-1), endsOn: day(1) });
    const texts = (await publicList()).body.map((a: { text: string }) => a.text);
    expect(texts).toEqual([
      'Campus Dakar : +221 33 820 10 96',
      'Rentrée le 5 octobre',
      'Portes ouvertes',
    ]);
  });

  it('refuse un lien dangereux, un texte trop long et une fin avant le début', async () => {
    const js = await dgA
      .post('/api/v1/communication/site-announcements')
      .send({ text: 'Piège', href: 'javascript:alert(1)' });
    expect(js.status).toBe(400);
    const long = await dgA
      .post('/api/v1/communication/site-announcements')
      .send({ text: 'x'.repeat(161) });
    expect(long.status).toBe(400);
    const dates = await dgA
      .post('/api/v1/communication/site-announcements')
      .send({ text: 'Dates', startsOn: day(3), endsOn: day(1) });
    expect(dates.status).toBe(400);
  });

  it('supprimer une annonce la retire du site et laisse une trace dans le journal', async () => {
    const del = await dgA.delete(`/api/v1/communication/site-announcements/${ids.first}`);
    expect(del.status).toBe(204);
    const texts = (await publicList()).body.map((a: { text: string }) => a.text);
    expect(texts).not.toContain('Rentrée le 5 octobre');
    const log = await fx.owner.auditLog.findFirst({
      where: {
        institutionId: A.id,
        action: 'communication.site_announcement.deleted',
        entityId: ids.first,
      },
    });
    expect(log).not.toBeNull();
  });

  it('un enseignant ne gère pas le bandeau (403)', async () => {
    expect((await profA.get('/api/v1/communication/site-announcements')).status).toBe(403);
    expect(
      (await profA.post('/api/v1/communication/site-announcements').send({ text: 'Non' })).status,
    ).toBe(403);
  });

  it('isolation : l’établissement B ne voit ni ne modifie les annonces de A (404)', async () => {
    const list = await dgB.get('/api/v1/communication/site-announcements');
    expect(list.status).toBe(200);
    expect(list.body).toEqual([]);
    const put = await dgB
      .put(`/api/v1/communication/site-announcements/${ids.second}`)
      .send({ text: 'Détourné' });
    expect(put.status).toBe(404);
    expect(
      (await dgB.delete(`/api/v1/communication/site-announcements/${ids.second}`)).status,
    ).toBe(404);
  });

  it('établissement inconnu : 404 ; module Communication désactivé : bandeau vide, annonces conservées', async () => {
    const unknown = await request(app.getHttpServer()).get(
      '/api/v1/public/site/etablissement-inexistant/announcements',
    );
    expect(unknown.status).toBe(404);
    await fx.owner.institutionModule.upsert({
      where: { institutionId_moduleCode: { institutionId: A.id, moduleCode: 'communication' } },
      create: { institutionId: A.id, moduleCode: 'communication', enabled: false },
      update: { enabled: false },
    });
    expect((await publicList()).body).toEqual([]);
    expect(await fx.owner.siteAnnouncement.count({ where: { institutionId: A.id } })).toBe(3);
    await fx.owner.institutionModule.update({
      where: { institutionId_moduleCode: { institutionId: A.id, moduleCode: 'communication' } },
      data: { enabled: true },
    });
    expect((await publicList()).body).toHaveLength(2);
  });
});
