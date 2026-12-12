/**
 * Bibliothèque numérique (module 22, première partie), sur PostgreSQL : ajout par la direction et par un enseignant
 * (limité à ses ressources), accès par formation pour l'étudiant (404 hors de ses formations), lecture du PDF,
 * suppression logique, isolation des établissements et permissions.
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
let profA: Agent;
let prof2A: Agent;
let studentA: Agent;
let regA: Agent;
let dgB: Agent;
const ids: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('LibA');
  B = await fx.institution('LibB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('li-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  dgB = await signIn(
    app,
    fx,
    await fx.user('li-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  profA = await signIn(app, fx, await fx.user('li-prof', role(A, 'teacher')));
  prof2A = await signIn(app, fx, await fx.user('li-prof2', role(A, 'teacher')));
  regA = await signIn(app, fx, await fx.user('li-reg', role(A, 'registrar')));
  const studentUser = await fx.user('li-etu', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);

  ids.year = (
    await dgA
      .post('/api/v1/academic-years')
      .send({ name: 'Année courante', startDate: day(-200), endDate: day(200) })
  ).body.id;
  const degree = await dgA.post('/api/v1/degrees').send({
    code: 'LIC',
    name: 'Licence',
    system: 'lmd',
    periodKind: 'semester',
    periodsPerLevel: 2,
  });
  for (const [key, code, name] of [
    ['nurse', 'LSIO', 'Sciences infirmières'],
    ['midwife', 'SF', 'Sage-femme'],
  ] as const) {
    ids[key] = (
      await dgA
        .post('/api/v1/programs')
        .send({ degreeId: degree.body.id, code, name, type: 'professional' })
    ).body.id;
  }
  ids.level = (
    await dgA.post(`/api/v1/programs/${ids.nurse}/levels`).send({ code: 'L1', name: 'L1', rank: 1 })
  ).body.id;
  ids.class = (
    await dgA.post('/api/v1/classes').send({
      academicYearId: ids.year,
      programId: ids.nurse,
      levelId: ids.level,
      code: 'L1A',
      name: 'LSIO 1 A',
      capacity: 100,
    })
  ).body.id;
  const student = await dgA.post('/api/v1/students').send({
    student: {
      lastName: 'Diop',
      firstName: 'Awa',
      sex: 'F',
      birthDate: '2003-03-15',
      phone: '77 000 00 00',
    },
    enrollment: {
      academicYearId: ids.year,
      programId: ids.nurse,
      levelId: ids.level,
      classId: ids.class,
    },
    confirmDuplicate: true,
  });
  expect(student.status, JSON.stringify(student.body)).toBe(201);
  await fx.owner.student.update({
    where: { id: student.body.id },
    data: { userId: studentUser.id },
  });
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('bibliothèque numérique', () => {
  it('la direction ajoute un livre PDF réservé à une formation, et une vidéo ouverte à tous', async () => {
    const book = await dgA
      .post('/api/v1/library/resources')
      .field('title', 'Précis d’anatomie')
      .field('author', 'Pr Ndiaye')
      .field('category', 'Anatomie & Physiologie')
      .field('kind', 'file')
      .field('programIds', ids.midwife!)
      .attach('file', PDF, 'anatomie.pdf');
    expect(book.status).toBe(201);
    expect(book.body.programs).toEqual([{ id: ids.midwife, name: 'Sage-femme' }]);
    ids.book = book.body.id;

    const video = await dgA.post('/api/v1/library/resources').send({
      title: 'Lavage des mains',
      category: 'Hygiène, sécurité et prévention des infections',
      kind: 'video',
      url: 'https://www.youtube.com/watch?v=abc',
      programIds: [],
    });
    expect(video.status).toBe(201);
    ids.video = video.body.id;

    const noUrl = await dgA
      .post('/api/v1/library/resources')
      .send({ title: 'Lien', category: 'Autres', kind: 'link', programIds: [] });
    expect(noUrl.status).toBe(400);
  });

  it('l’étudiant ne voit que les ressources générales et celles de ses formations', async () => {
    const list = await studentA.get('/api/v1/library/resources');
    expect(list.status).toBe(200);
    expect(list.body.data.map((r: { id: string }) => r.id)).toEqual([ids.video]);
    expect((await studentA.get(`/api/v1/library/resources/${ids.book}`)).status).toBe(404);
    expect((await studentA.get(`/api/v1/library/resources/${ids.book}/file`)).status).toBe(404);

    // Ouvert à sa formation : visible et lisible.
    const put = await dgA.put(`/api/v1/library/resources/${ids.book}`).send({
      title: 'Précis d’anatomie',
      category: 'Anatomie & Physiologie',
      kind: 'file',
      programIds: [ids.midwife, ids.nurse],
    });
    expect(put.status).toBe(200);
    const file = await studentA.get(`/api/v1/library/resources/${ids.book}/file`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('application/pdf');
    expect(file.headers['content-disposition']).toMatch(/^inline/);

    expect((await studentA.post('/api/v1/library/resources').send({})).status).toBe(403);
  });

  it('un enseignant ajoute ses livres et ne modifie que les siens', async () => {
    const own = await profA.post('/api/v1/library/resources').send({
      title: 'Fiches de biochimie',
      category: 'Biochimie clinique',
      kind: 'link',
      url: 'https://exemple.sn/biochimie',
      programIds: [],
    });
    expect(own.status).toBe(201);
    expect(own.body.canManage).toBe(true);

    const other = await prof2A.delete(`/api/v1/library/resources/${own.body.id}`);
    expect(other.status).toBe(403);
    expect(other.body.error.code).toBe('NOT_AUTHOR');
    expect((await profA.delete(`/api/v1/library/resources/${ids.video}`)).status).toBe(403);

    expect((await profA.delete(`/api/v1/library/resources/${own.body.id}`)).status).toBe(204);
    expect((await profA.get(`/api/v1/library/resources/${own.body.id}`)).status).toBe(404);
  });

  it('la scolarité lit sans ajouter ; un autre établissement ne voit rien (404)', async () => {
    expect((await regA.get('/api/v1/library/resources')).status).toBe(200);
    expect(
      (
        await regA
          .post('/api/v1/library/resources')
          .send({ title: 'x', category: 'x', kind: 'link' })
      ).status,
    ).toBe(403);
    expect((await dgB.get(`/api/v1/library/resources/${ids.book}`)).status).toBe(404);
    const listB = await dgB.get('/api/v1/library/resources');
    expect(listB.body.data).toEqual([]);
  });

  it('la vue d’ensemble compte les ressources par catégorie', async () => {
    const overview = await dgA.get('/api/v1/library/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.canManage).toBe(true);
    expect(overview.body.total).toBe(2);
  });

  it('le site montre sans connexion les titres des ressources ouvertes à tous, jamais leur contenu', async () => {
    const pub = (path: string) =>
      request(app.getHttpServer()).get(`/api/v1/public/library/liba-${fx.run}${path}`);
    const overview = await pub('/overview');
    expect(overview.status).toBe(200);
    expect(overview.body).toMatchObject({ total: 1, canManage: false });
    const list = await pub('/resources');
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ id: ids.video, url: null, canManage: false });
    expect((await pub(`/resources/${ids.book}/cover`)).status).toBe(404);
    const unknown = await request(app.getHttpServer()).get(
      '/api/v1/public/library/inconnu-xyz/overview',
    );
    expect(unknown.status).toBe(404);
    expect(
      (await request(app.getHttpServer()).get(`/api/v1/library/resources/${ids.video}/file`))
        .status,
    ).toBe(401);
  });
});
