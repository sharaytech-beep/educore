/**
 * Évaluations d'UE (D-52), sur PostgreSQL : règle « examen d'UE » (EF par matière 40 %, ES par UE 60 %, rattrapage
 * d'UE), responsable d'UE par classe, saisie réservée au responsable, notes d'UE calculées, composante contrôlée.
 */
import type { INestApplication } from '@nestjs/common';
import { GRADING_PRESETS } from '@educore/shared';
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
let dgA: Agent;
let deA: Agent;
let respA: Agent;
let otherA: Agent;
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
  A = await fx.institution('UeNotesA');
  dgA = await signIn(
    app,
    fx,
    await fx.user('ue-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  deA = await signIn(
    app,
    fx,
    await fx.user('ue-dea', { ...role(A, 'academic_director'), mfa: true }),
  );
  const respUser = await fx.user('ue-resp', role(A, 'teacher'));
  respA = await signIn(app, fx, respUser);
  const otherUser = await fx.user('ue-other', role(A, 'teacher'));
  otherA = await signIn(app, fx, otherUser);

  ids.year = (
    await dgA
      .post('/api/v1/academic-years')
      .send({ name: 'Année courante', startDate: day(-200), endDate: day(200) })
  ).body.id;
  await dgA.post(`/api/v1/academic-years/${ids.year}/set-current`);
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
      .send({
        degreeId: degree.body.id,
        code: 'LSIO',
        name: 'Sciences infirmières',
        type: 'professional',
      })
  ).body.id;
  ids.level = (
    await dgA
      .post(`/api/v1/programs/${ids.program}/levels`)
      .send({ code: 'L1', name: 'L1', rank: 1 })
  ).body.id;
  ids.class = (
    await dgA.post('/api/v1/classes').send({
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      code: 'LSIO1',
      name: 'LSIO 1',
    })
  ).body.id;
  const cur = await dgA
    .post('/api/v1/curricula')
    .send({ programId: ids.program, academicYearId: ids.year });
  ids.unit = (
    await dgA.post(`/api/v1/curricula/${cur.body.id}/units`).send({
      levelId: ids.level,
      periodIndex: 1,
      code: 'SIO111',
      name: 'Connaissances de base',
      credits: 4,
    })
  ).body.id;
  for (const [key, code, name] of [
    ['deonto', 'SIO1111', 'Déontologie'],
    ['sns', 'SIO1112', 'Système national de santé'],
  ] as const) {
    ids[key] = (
      await dgA.post('/api/v1/subjects').send({ code, name, courseTypes: ['lecture'] })
    ).body.id;
    await dgA.post(`/api/v1/teaching-units/${ids.unit}/subjects`).send({ subjectId: ids[key] });
  }
  ids.resp = (
    await dgA
      .post('/api/v1/teachers')
      .send({ userId: respUser.id, firstName: 'Papa', lastName: 'Ndiaye' })
  ).body.id;
  ids.other = (
    await dgA
      .post('/api/v1/teachers')
      .send({ userId: otherUser.id, firstName: 'Awa', lastName: 'Fall' })
  ).body.id;
  for (const [teacher, subject] of [
    ['resp', 'deonto'],
    ['other', 'sns'],
  ] as const) {
    await dgA.post('/api/v1/teaching-assignments').send({
      teacherId: ids[teacher],
      classId: ids.class,
      subjectId: ids[subject],
      courseType: 'lecture',
      plannedHours: 20,
    });
  }
  const s = await dgA.post('/api/v1/students').send({
    student: { lastName: 'Diallo', firstName: 'Khadidiatou', sex: 'F' },
    enrollment: {
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      classId: ids.class,
    },
  });
  ids.student = s.body.id;
  ids.scale = (
    await dgA.post('/api/v1/grade-scales').send({ name: 'Sur 20', kind: 'numeric', max: 20 })
  ).body.id;
  const rule = await dgA.post('/api/v1/grading-rules').send({
    scope: 'program',
    programId: ids.program,
    name: 'Examen d’UE',
    config: GRADING_PRESETS.lmd_unit_exam.config,
  });
  expect(rule.status).toBe(201);
});

afterAll(async () => {
  await app?.close();
});

const evaluation = (agent: Agent, body: Record<string, unknown>) =>
  agent.post('/api/v1/assessments').send({
    classId: ids.class,
    type: 'exam',
    gradeScaleId: ids.scale,
    coefficient: '1',
    ...body,
  });

describe('responsables d’UE', () => {
  it('les UE de la maquette de la classe ; désignation par la direction, refusée à l’enseignant', async () => {
    const list = await deA.get(`/api/v1/unit-responsibles?classId=${ids.class}`);
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ unitCode: 'SIO111', teacherId: null, credits: 4 });
    expect(list.body[0].candidates.map((c: { id: string }) => c.id).sort()).toEqual(
      [ids.resp, ids.other].sort(),
    );
    const body = { classId: ids.class, teachingUnitId: ids.unit, teacherId: ids.resp };
    expect((await respA.put('/api/v1/unit-responsibles').send(body)).status).toBe(403);
    const set = await dgA.put('/api/v1/unit-responsibles').send(body);
    expect(set.status).toBe(200);
    expect(set.body[0]).toMatchObject({ teacherId: ids.resp, teacherName: 'Papa Ndiaye' });
    const bogus = await dgA
      .put('/api/v1/unit-responsibles')
      .send({ ...body, teachingUnitId: ids.class });
    expect(bogus.status).toBe(404);
  });
});

describe('évaluations d’UE', () => {
  it('composantes du bon niveau ; seul le responsable crée et saisit l’examen d’UE', async () => {
    const components = await deA.get(`/api/v1/assessments/components?classId=${ids.class}`);
    expect(components.body.components).toEqual([
      expect.objectContaining({ key: 'ef', level: 'subject' }),
      expect.objectContaining({ key: 'es', level: 'unit' }),
    ]);
    expect(components.body.units).toEqual([
      expect.objectContaining({ id: ids.unit, code: 'SIO111', periodIndex: 1 }),
    ]);

    // L'ES ne se note pas par matière, l'EF pas par UE ; jamais les deux cibles.
    const wrong1 = await evaluation(respA, { subjectId: ids.deonto, title: 'ES', component: 'es' });
    expect(wrong1.body.error.code).toBe('UNKNOWN_COMPONENT');
    const wrong2 = await evaluation(respA, {
      teachingUnitId: ids.unit,
      title: 'EF',
      component: 'ef',
    });
    expect(wrong2.body.error.code).toBe('UNKNOWN_COMPONENT');
    const both = await evaluation(respA, {
      subjectId: ids.deonto,
      teachingUnitId: ids.unit,
      title: 'X',
      component: 'es',
    });
    expect(both.status).toBe(400);

    // Un enseignant de l'UE qui n'en est pas responsable ne crée pas l'examen d'UE.
    const notResp = await evaluation(otherA, {
      teachingUnitId: ids.unit,
      title: 'ES',
      component: 'es',
    });
    expect(notResp.status).toBe(403);
    const es = await evaluation(respA, {
      teachingUnitId: ids.unit,
      title: 'ES SIO111',
      component: 'es',
    });
    expect(es.status).toBe(201);
    expect(es.body).toMatchObject({
      level: 'unit',
      subjectId: null,
      teachingUnitId: ids.unit,
      subjectName: 'SIO111 — Connaissances de base',
    });
    ids.es = es.body.id;
    await respA.post(`/api/v1/assessments/${ids.es}/open`);
    // L'autre enseignant ne voit pas l'évaluation d'UE (404) et ne la saisit pas.
    const hidden = await otherA
      .put(`/api/v1/assessments/${ids.es}/grades`)
      .send({ entries: [{ studentId: ids.student, state: 'graded', value: '13' }] });
    expect(hidden.status).toBe(404);
    const saved = await respA
      .put(`/api/v1/assessments/${ids.es}/grades`)
      .send({ entries: [{ studentId: ids.student, state: 'graded', value: '13' }] });
    expect(saved.status).toBe(200);
    expect(saved.body.saved).toBe(1);
    await respA.post(`/api/v1/assessments/${ids.es}/close`);
    expect((await deA.post(`/api/v1/assessments/${ids.es}/validate`)).status).toBe(200);

    const marks = await respA.get(
      `/api/v1/unit-marks?classId=${ids.class}&teachingUnitId=${ids.unit}`,
    );
    expect(marks.status).toBe(200);
    expect(marks.body).toEqual([
      expect.objectContaining({
        studentId: ids.student,
        components: { es: '13' },
        retake: null,
        ruleVersion: 1,
      }),
    ]);
    // L'enseignant d'une seule matière ne lit pas les notes de l'UE.
    expect(
      (await otherA.get(`/api/v1/unit-marks?classId=${ids.class}&teachingUnitId=${ids.unit}`))
        .status,
    ).toBe(404);

    // EF par matière, saisi par l'enseignant de chaque matière.
    for (const [agent, subject, value] of [
      [respA, 'deonto', '14'],
      [otherA, 'sns', '12'],
    ] as const) {
      const ef = await evaluation(agent, {
        subjectId: ids[subject],
        title: 'EF',
        component: 'ef',
        type: 'continuous',
      });
      expect(ef.status).toBe(201);
      await agent.post(`/api/v1/assessments/${ef.body.id}/open`);
      await agent
        .put(`/api/v1/assessments/${ef.body.id}/grades`)
        .send({ entries: [{ studentId: ids.student, state: 'graded', value }] });
      await agent.post(`/api/v1/assessments/${ef.body.id}/close`);
      expect((await deA.post(`/api/v1/assessments/${ef.body.id}/validate`)).status).toBe(200);
    }
    const sheet = await deA.get(`/api/v1/students/${ids.student}/grades`);
    expect(sheet.body.units).toEqual([
      expect.objectContaining({
        teachingUnitId: ids.unit,
        unitName: 'SIO111 — Connaissances de base',
        marks: expect.objectContaining({ components: { es: '13' } }),
      }),
    ]);
    expect(
      sheet.body.subjects.map((s: { average: { average: string } }) => s.average.average).sort(),
    ).toEqual(['12', '14']);
  });
});
