/**
 * Stages et entreprises (module 21), sur PostgreSQL : partenaires et encadreurs, stage d'un étudiant, droits de
 * l'encadreur externe (ses stagiaires seulement, 404 ailleurs), évaluations, présences, validation, isolation des
 * établissements et refus des rôles non autorisés.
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
let B: Inst;
let dgA: Agent;
let dgB: Agent;
let encA: Agent;
let enc2A: Agent;
let studentA: Agent;
let regA: Agent;
const ids: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('StgA');
  B = await fx.institution('StgB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('st-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  dgB = await signIn(
    app,
    fx,
    await fx.user('st-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  regA = await signIn(app, fx, await fx.user('st-reg', role(A, 'registrar')));
  // Encadreurs hospitaliers : comptes externes avec le rôle enseignant (portée limitée à leurs stagiaires).
  const encUser = await fx.user('st-enc', role(A, 'teacher'));
  const enc2User = await fx.user('st-enc2', role(A, 'teacher'));
  encA = await signIn(app, fx, encUser);
  enc2A = await signIn(app, fx, enc2User);
  ids.encUser = encUser.id;
  ids.enc2User = enc2User.id;
  const studentUser = await fx.user('st-etu', role(A, 'student'));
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
  ids.program = (
    await dgA.post('/api/v1/programs').send({
      degreeId: degree.body.id,
      code: 'LSIO',
      name: 'Sciences infirmières',
      type: 'professional',
    })
  ).body.id;
  ids.level = (
    await dgA
      .post(`/api/v1/programs/${ids.program}/levels`)
      .send({ code: 'L2', name: 'L2', rank: 2 })
  ).body.id;
  ids.class = (
    await dgA.post('/api/v1/classes').send({
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      code: 'L2A',
      name: 'LSIO 2 A',
      capacity: 100,
    })
  ).body.id;
  const student = await dgA.post('/api/v1/students').send({
    student: {
      lastName: 'Ndiaye',
      firstName: 'Fatou',
      sex: 'F',
      birthDate: '2002-05-10',
      phone: '77 111 11 11',
    },
    enrollment: {
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      classId: ids.class,
    },
    confirmDuplicate: true,
  });
  expect(student.status, JSON.stringify(student.body)).toBe(201);
  ids.student = student.body.id;
  await fx.owner.student.update({ where: { id: ids.student }, data: { userId: studentUser.id } });
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('stages et entreprises', () => {
  it('la direction enregistre un hôpital partenaire et ses encadreurs', async () => {
    const partner = await dgA.post('/api/v1/internships/partners').send({
      name: 'Hôpital Principal',
      kind: 'hospital',
      city: 'Dakar',
      agreementStart: day(-30),
      agreementEnd: day(330),
    });
    expect(partner.status, JSON.stringify(partner.body)).toBe(201);
    expect(partner.body).toMatchObject({ kind: 'hospital', agreementStatus: 'active' });
    ids.partner = partner.body.id;

    const bad = await dgA
      .post('/api/v1/internships/partners')
      .send({ name: 'X', kind: 'hospital', agreementStart: day(10), agreementEnd: day(1) });
    expect(bad.status).toBe(400);

    for (const [key, first, user] of [
      ['sup', 'Aminata', ids.encUser],
      ['sup2', 'Moussa', ids.enc2User],
    ] as const) {
      const s = await dgA.post('/api/v1/internships/supervisors').send({
        organizationId: ids.partner,
        firstName: first,
        lastName: 'Sow',
        title: 'Infirmière major',
      });
      expect(s.status).toBe(201);
      ids[key] = s.body.id;
      const link = await dgA
        .put(`/api/v1/internships/supervisors/${s.body.id}/account`)
        .send({ userId: user });
      expect(link.body.hasAccount).toBe(true);
    }
  });

  it('un stage est créé ; l’étudiant et son encadreur le voient, pas l’autre encadreur (404)', async () => {
    const created = await dgA.post('/api/v1/internships').send({
      studentId: ids.student,
      organizationId: ids.partner,
      supervisorId: ids.sup,
      title: 'Stage de médecine',
      startDate: day(-5),
      endDate: day(25),
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body).toMatchObject({ status: 'planned', className: 'LSIO 2 A' });
    ids.internship = created.body.id;

    const mine = await studentA.get('/api/v1/internships');
    expect(mine.body.data.map((i: { id: string }) => i.id)).toEqual([ids.internship]);
    const enc = await encA.get(`/api/v1/internships/${ids.internship}`);
    expect(enc.status).toBe(200);
    expect(enc.body.can.evaluateAsSupervisor).toBe(true);
    expect((await enc2A.get(`/api/v1/internships/${ids.internship}`)).status).toBe(404);
    expect((await enc2A.get('/api/v1/internships')).body.data).toEqual([]);
  });

  it('l’encadreur note les présences et évalue ; l’autre encadreur et l’étudiant ne le peuvent pas', async () => {
    await dgA.post(`/api/v1/internships/${ids.internship}/status`).send({ status: 'ongoing' });
    const att = await encA
      .post(`/api/v1/internships/${ids.internship}/attendance`)
      .send({ date: day(-1), status: 'present' });
    expect(att.status, JSON.stringify(att.body)).toBe(200);
    expect(att.body).toEqual([{ date: day(-1), status: 'present', comment: null }]);
    const outside = await encA
      .post(`/api/v1/internships/${ids.internship}/attendance`)
      .send({ date: day(60), status: 'present' });
    expect(outside.status).toBe(409);
    expect(
      (
        await studentA
          .post(`/api/v1/internships/${ids.internship}/attendance`)
          .send({ date: day(-1), status: 'present' })
      ).status,
    ).toBe(403);

    const ev = await encA
      .post(`/api/v1/internships/${ids.internship}/evaluation/supervisor`)
      .send({ score: 15.5, comment: 'Très impliquée.' });
    expect(ev.status).toBe(200);
    expect(ev.body.supervisorScore).toBe(15.5);
    expect(
      (
        await studentA
          .post(`/api/v1/internships/${ids.internship}/evaluation/supervisor`)
          .send({ score: 20 })
      ).status,
    ).toBe(403);
  });

  it('validation : seulement après la fin du stage, avec la note finale ; ensuite le stage ne change plus', async () => {
    const early = await dgA
      .post(`/api/v1/internships/${ids.internship}/validate`)
      .send({ finalScore: 15 });
    expect(early.status).toBe(409);
    await dgA.post(`/api/v1/internships/${ids.internship}/status`).send({ status: 'completed' });
    const got = await dgA.get(`/api/v1/internships/${ids.internship}`);
    expect(got.body.proposedScore).toBe(15.5);
    const ok = await dgA
      .post(`/api/v1/internships/${ids.internship}/validate`)
      .send({ finalScore: 15 });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status: 'validated', finalScore: 15 });
    const late = await encA
      .post(`/api/v1/internships/${ids.internship}/evaluation/supervisor`)
      .send({ score: 10 });
    expect(late.status).toBe(403);
    const audit = await fx.owner.auditLog.count({
      where: { institutionId: A.id, entityType: 'internship', entityId: ids.internship },
    });
    expect(audit).toBeGreaterThanOrEqual(5);
  });

  it('rôles non autorisés et isolation entre établissements', async () => {
    expect(
      (await regA.post('/api/v1/internships/partners').send({ name: 'Y', kind: 'company' })).status,
    ).toBe(403);
    expect((await studentA.post('/api/v1/internships').send({})).status).toBe(403);
    expect((await dgB.get(`/api/v1/internships/${ids.internship}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/internships/partners/${ids.partner}`)).status).toBe(404);
    expect((await dgB.get('/api/v1/internships')).body.data).toEqual([]);
    // Un établissement B ne peut pas rattacher un étudiant de A.
    const partnerB = await dgB
      .post('/api/v1/internships/partners')
      .send({ name: 'Clinique B', kind: 'hospital' });
    const cross = await dgB.post('/api/v1/internships').send({
      studentId: ids.student,
      organizationId: partnerB.body.id,
      title: 'Intrus',
      startDate: day(1),
      endDate: day(10),
    });
    expect(cross.status).toBe(404);
  });
});
