/**
 * Extension santé (module 20), sur PostgreSQL : services et capacités, plan de rotations (affectation proposée sans
 * dépassement, case ajustée), carnet de stage (l'étudiant déclare, seul son encadreur valide, évaluations tracées),
 * isolation, et désactivation de l'extension sans perte de données.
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
const ids: Record<string, string> = {};
const students: string[] = [];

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
  A = await fx.institution('CliA');
  B = await fx.institution('CliB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('cl-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  dgB = await signIn(
    app,
    fx,
    await fx.user('cl-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  const encUser = await fx.user('cl-enc', role(A, 'teacher'));
  const enc2User = await fx.user('cl-enc2', role(A, 'teacher'));
  encA = await signIn(app, fx, encUser);
  enc2A = await signIn(app, fx, enc2User);
  ids.encUser = encUser.id;
  const studentUser = await fx.user('cl-etu', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);

  ids.year = (
    await dgA
      .post('/api/v1/academic-years')
      .send({ name: 'Année', startDate: day(-200), endDate: day(200) })
  ).body.id;
  const degree = await dgA.post('/api/v1/degrees').send({
    code: 'LIC',
    name: 'Licence',
    system: 'lmd',
    periodKind: 'semester',
    periodsPerLevel: 2,
  });
  ids.program = (
    await dgA
      .post('/api/v1/programs')
      .send({ degreeId: degree.body.id, code: 'SF', name: 'Sage-femme', type: 'professional' })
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
      code: 'SF2',
      name: 'SF 2',
      capacity: 100,
    })
  ).body.id;
  for (const [i, name] of ['Awa', 'Binta', 'Coumba'].entries()) {
    const s = await dgA.post('/api/v1/students').send({
      student: {
        lastName: `Fall${i}`,
        firstName: name,
        sex: 'F',
        birthDate: '2003-01-0' + (i + 1),
        phone: `77 222 22 2${i}`,
      },
      enrollment: {
        academicYearId: ids.year,
        programId: ids.program,
        levelId: ids.level,
        classId: ids.class,
      },
      confirmDuplicate: true,
    });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    students.push(s.body.id);
  }
  await fx.owner.student.update({ where: { id: students[0]! }, data: { userId: studentUser.id } });
  ids.partner = (
    await dgA.post('/api/v1/internships/partners').send({ name: 'CHU', kind: 'hospital' })
  ).body.id;
  const sup = await dgA
    .post('/api/v1/internships/supervisors')
    .send({ organizationId: ids.partner, firstName: 'Aïda', lastName: 'Ba' });
  ids.sup = sup.body.id;
  await dgA.put(`/api/v1/internships/supervisors/${ids.sup}/account`).send({ userId: ids.encUser });
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('extension santé', () => {
  it('services : capacité contrôlée à l’affectation d’un stage', async () => {
    const mat = await dgA
      .post('/api/v1/clinical/units')
      .send({ organizationId: ids.partner, name: 'Maternité', capacity: 1 });
    expect(mat.status, JSON.stringify(mat.body)).toBe(201);
    ids.maternite = mat.body.id;
    ids.pediatrie = (
      await dgA
        .post('/api/v1/clinical/units')
        .send({ organizationId: ids.partner, name: 'Pédiatrie', capacity: 2 })
    ).body.id;
    const first = await dgA.post('/api/v1/internships').send({
      studentId: students[0],
      organizationId: ids.partner,
      careUnitId: ids.maternite,
      supervisorId: ids.sup,
      title: 'Stage en maternité',
      startDate: day(-3),
      endDate: day(20),
    });
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    ids.internship = first.body.id;
    const full = await dgA.post('/api/v1/internships').send({
      studentId: students[1],
      organizationId: ids.partner,
      careUnitId: ids.maternite,
      title: 'Stage en maternité',
      startDate: day(0),
      endDate: day(5),
    });
    expect(full.status).toBe(409);
    expect(full.body.error.code).toBe('UNIT_FULL');
  });

  it('rotations : affectation proposée sans dépasser les capacités, case ajustée à la main', async () => {
    const plan = await dgA.post('/api/v1/clinical/rotations').send({
      classId: ids.class,
      title: 'Rotations S2',
      periods: [
        { startDate: day(40), endDate: day(54) },
        { startDate: day(55), endDate: day(69) },
      ],
      careUnitIds: [ids.maternite, ids.pediatrie],
    });
    expect(plan.status, JSON.stringify(plan.body)).toBe(201);
    ids.plan = plan.body.id;
    const auto = await dgA.post(`/api/v1/clinical/rotations/${ids.plan}/auto`);
    expect(auto.status, JSON.stringify(auto.body)).toBe(200);
    expect(auto.body.overloads).toEqual([]);
    // 3 places par période (1 + 2) pour 3 étudiants : tout le monde est affecté ; la maternité (1 place) accueille
    // un étudiant différent à chaque période (rotation), sans dépassement.
    expect(Object.keys(auto.body.assignments)).toHaveLength(6);
    const inMaternity = (p: number) =>
      students.filter((s) => auto.body.assignments[`${s}:${p}`] === ids.maternite);
    expect(inMaternity(1)).toHaveLength(1);
    expect(inMaternity(2)).toHaveLength(1);
    expect(inMaternity(1)[0]).not.toBe(inMaternity(2)[0]);
    const moved = await dgA
      .put(`/api/v1/clinical/rotations/${ids.plan}/assign`)
      .send({ studentId: students[0], period: 1, careUnitId: null });
    expect(moved.body.assignments[`${students[0]}:1`]).toBeUndefined();
  });

  it('carnet : l’étudiant déclare, seul son encadreur valide ; les évaluations sont tracées', async () => {
    const fw = await dgA.post('/api/v1/clinical/frameworks').send({
      name: 'Carnet sage-femme L2',
      programId: ids.program,
      levelRank: 2,
      competencies: [
        {
          code: 'C1',
          name: 'Surveiller le travail',
          acts: [
            { name: 'Toucher vaginal', mode: 'perform', targetCount: 2 },
            { name: 'Lecture du partogramme', mode: 'observe', targetCount: 1 },
          ],
        },
      ],
    });
    expect(fw.status, JSON.stringify(fw.body)).toBe(201);
    expect(fw.body.validated).toBe(false);
    const actId = fw.body.competencies[0].acts[0].id;
    ids.competency = fw.body.competencies[0].id;

    await dgA.post(`/api/v1/internships/${ids.internship}/status`).send({ status: 'ongoing' });
    const declared = await studentA
      .post(`/api/v1/clinical/logbook/${ids.internship}/entries`)
      .send({ actId, date: day(-1), mode: 'performed', count: 2, note: 'Sous supervision.' });
    expect(declared.status, JSON.stringify(declared.body)).toBe(201);
    expect(declared.body.competencies[0].acts[0]).toMatchObject({ pending: 2, validated: 0 });
    const entryId = declared.body.entries[0].id;
    expect(
      (
        await studentA
          .post(`/api/v1/clinical/logbook/${ids.internship}/entries`)
          .send({ actId, date: day(30), mode: 'performed' })
      ).status,
    ).toBe(409);

    expect((await enc2A.get(`/api/v1/clinical/logbook/${ids.internship}`)).status).toBe(404);
    expect(
      (
        await enc2A
          .post(`/api/v1/clinical/logbook/entries/${entryId}/review`)
          .send({ decision: 'validated' })
      ).status,
    ).toBe(404);
    expect(
      (
        await studentA
          .post(`/api/v1/clinical/logbook/entries/${entryId}/review`)
          .send({ decision: 'validated' })
      ).status,
    ).toBe(403);
    const ok = await encA
      .post(`/api/v1/clinical/logbook/entries/${entryId}/review`)
      .send({ decision: 'validated' });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.competencies[0].progress).toBe(67);

    for (const level of ['in_progress', 'acquired']) {
      const ev = await encA
        .post(`/api/v1/clinical/logbook/${ids.internship}/competencies`)
        .send({ competencyId: ids.competency, level });
      expect(ev.status).toBe(200);
    }
    const book = await studentA.get(`/api/v1/clinical/logbook/${ids.internship}`);
    expect(book.body.competencies[0].level).toBe('acquired');
    expect(
      await fx.owner.competencyEvaluation.count({ where: { internshipId: ids.internship } }),
    ).toBe(2);
  });

  it('isolation et désactivation de l’extension sans perte de données', async () => {
    expect((await dgB.get(`/api/v1/clinical/rotations/${ids.plan}`)).status).toBe(404);
    expect((await dgB.get('/api/v1/clinical/units')).body).toEqual([]);
    const off = await dgA.patch('/api/v1/institution/modules/health').send({ enabled: false });
    expect(off.status, JSON.stringify(off.body)).toBe(200);
    expect((await dgA.get('/api/v1/clinical/units')).status).toBe(403);
    expect((await studentA.get(`/api/v1/clinical/logbook/${ids.internship}`)).status).toBe(403);
    expect(await fx.owner.logbookEntry.count({ where: { internshipId: ids.internship } })).toBe(1);
    await dgA.patch('/api/v1/institution/modules/health').send({ enabled: true });
    expect((await dgA.get('/api/v1/clinical/units')).body).toHaveLength(2);
  });
});
