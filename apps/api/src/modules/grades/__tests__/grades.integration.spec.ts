/**
 * Tests d'intégration du module 12 (prompt 12, « Tests ») sur PostgreSQL : barèmes et conversions, saisie réservée à
 * l'enseignant affecté, note verrouillée non modifiable (API et base), correction tracée, moyennes conformes à la règle
 * configurée (scénario 5, première partie) et à sa nouvelle version, import Excel, sessions d'examen, fiche étudiant,
 * isolation (404) et refus (403).
 */
import type { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { GRADING_PRESETS, type GradingConfig } from '@educore/shared';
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
let deA: Agent;
let profA: Agent;
let prof2A: Agent;
let studentA: Agent;
let dgB: Agent;
type Key =
  | 'year'
  | 'program'
  | 'class'
  | 'subject'
  | 'room'
  | 'sy'
  | 'aminata'
  | 'binta'
  | 'on20'
  | 'on10'
  | 'abc'
  | 'cc'
  | 'exam'
  | 'correction';
const ids = {} as Record<Key, string>;
const matricules: Record<'aminata' | 'binta', string> = { aminata: '', binta: '' };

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
  A = await fx.institution('NotesA');
  B = await fx.institution('NotesB');
  dgA = await signIn(app, fx, await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }));
  deA = await signIn(app, fx, await fx.user('dea', { ...role(A, 'academic_director'), mfa: true }));
  const profUser = await fx.user('profa', role(A, 'teacher'));
  profA = await signIn(app, fx, profUser);
  const prof2User = await fx.user('prof2a', role(A, 'teacher'));
  prof2A = await signIn(app, fx, prof2User);
  const studentUser = await fx.user('etua', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);
  dgB = await signIn(app, fx, await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true }));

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
      .send({ degreeId: degree.body.id, code: 'GL', name: 'Génie logiciel', type: 'professional' })
  ).body.id;
  const level = (
    await dgA
      .post(`/api/v1/programs/${ids.program}/levels`)
      .send({ code: 'L1', name: 'L1', rank: 1 })
  ).body.id;
  ids.class = (
    await dgA.post('/api/v1/classes').send({
      academicYearId: ids.year,
      programId: ids.program,
      levelId: level,
      code: 'GL-L1-A',
      name: 'GL L1 A',
    })
  ).body.id;
  ids.subject = (
    await dgA
      .post('/api/v1/subjects')
      .send({ code: 'MATH1', name: 'Analyse 1', courseTypes: ['lecture'] })
  ).body.id;
  const campus = (await dgA.post('/api/v1/campuses').send({ code: 'DKR', name: 'Dakar' })).body.id;
  ids.room = (
    await dgA
      .post('/api/v1/rooms')
      .send({ campusId: campus, name: 'Amphi', type: 'amphitheater', capacity: 200 })
  ).body.id;
  ids.sy = (
    await dgA
      .post('/api/v1/teachers')
      .send({ userId: profUser.id, firstName: 'Ousmane', lastName: 'Sy' })
  ).body.id;
  await dgA
    .post('/api/v1/teachers')
    .send({ userId: prof2User.id, firstName: 'Awa', lastName: 'Fall' });
  await dgA.post('/api/v1/teaching-assignments').send({
    teacherId: ids.sy,
    classId: ids.class,
    subjectId: ids.subject,
    courseType: 'lecture',
    plannedHours: 40,
  });
  for (const [last, first, user, key] of [
    ['Ndiaye', 'Aminata', studentUser.id, 'aminata'],
    ['Sarr', 'Binta', null, 'binta'],
  ] as const) {
    const s = await dgA.post('/api/v1/students').send({
      student: { lastName: last, firstName: first, sex: 'F' },
      enrollment: {
        academicYearId: ids.year,
        programId: ids.program,
        levelId: level,
        classId: ids.class,
      },
    });
    ids[key] = s.body.id;
    matricules[key] = s.body.matricule;
    if (user) await fx.owner.student.update({ where: { id: s.body.id }, data: { userId: user } });
  }
  // Règle de l'établissement : contrôle continu 40 %, examen 60 %, matière acquise à 10.
  const rule = await dgA.post('/api/v1/grading-rules').send({
    scope: 'institution',
    name: 'LMD',
    config: GRADING_PRESETS.lmd_compensation.config,
  });
  expect(rule.status).toBe(201);
});

afterAll(async () => {
  await app?.close();
});

const sheetOf = async (agent: Agent, id: string) =>
  (await agent.get(`/api/v1/assessments/${id}/sheet`)).body as {
    students: {
      studentId: string;
      state: string | null;
      value: string | null;
      locked: boolean;
      gradeId: string | null;
    }[];
  };

describe('barèmes', () => {
  it('numériques (/20, /10, %), par niveaux ; réservés à la direction', async () => {
    const on20 = await dgA
      .post('/api/v1/grade-scales')
      .send({ name: 'Sur 20', kind: 'numeric', max: 20 });
    expect(on20.status).toBe(201);
    expect(on20.body.label).toBe('/20');
    ids.on20 = on20.body.id;
    ids.on10 = (
      await dgA.post('/api/v1/grade-scales').send({ name: 'Sur 10', kind: 'numeric', max: '10' })
    ).body.id;
    const pct = await dgA
      .post('/api/v1/grade-scales')
      .send({ name: 'Pourcentage', kind: 'numeric', isPercent: true, max: 100 });
    expect(pct.body).toMatchObject({ label: '%', max: '100' });
    const abc = await dgA.post('/api/v1/grade-scales').send({
      name: 'Lettres',
      kind: 'levels',
      levels: [
        { code: 'a', label: 'Très bien', ratio: 1 },
        { code: 'B', label: 'Bien', ratio: 0.75 },
        { code: 'C', label: 'Passable', ratio: 0.5 },
      ],
    });
    expect(abc.body.label).toBe('A, B, C');
    ids.abc = abc.body.id;

    const dup = await dgA.post('/api/v1/grade-scales').send({
      name: 'Doublon',
      kind: 'levels',
      levels: [
        { code: 'A', label: 'x', ratio: 1 },
        { code: 'a', label: 'y', ratio: 0 },
      ],
    });
    expect(dup.status).toBe(400);
    expect(
      (await profA.post('/api/v1/grade-scales').send({ name: 'X', kind: 'numeric', max: 5 }))
        .status,
    ).toBe(403);
    expect((await profA.get('/api/v1/grade-scales')).status).toBe(200);
  });
});

describe('évaluations et saisie', () => {
  it('l’enseignant affecté crée une évaluation ; un autre enseignant est refusé ; composante contrôlée', async () => {
    const base = {
      classId: ids.class,
      subjectId: ids.subject,
      title: 'Devoir 1',
      type: 'homework',
      component: 'cc',
      gradeScaleId: ids.on20,
      coefficient: '1',
      date: day(-10),
    };
    const created = await profA.post('/api/v1/assessments').send(base);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      status: 'draft',
      componentLabel: 'Contrôle continu',
      headcount: 2,
    });
    ids.cc = created.body.id;
    const other = await prof2A.post('/api/v1/assessments').send(base);
    expect(other.status).toBe(403);
    expect(other.body.error.code).toBe('NOT_ASSIGNED');
    const unknown = await profA.post('/api/v1/assessments').send({ ...base, component: 'oral' });
    expect(unknown.status).toBe(409);
    expect(unknown.body.error.code).toBe('UNKNOWN_COMPONENT');
    const components = await profA.get(`/api/v1/assessments/components?classId=${ids.class}`);
    expect(components.body.components.map((c: { key: string }) => c.key)).toEqual(['cc', 'exam']);
    // Liste « notes à saisir » : l'enseignant ne voit que les siennes.
    expect((await profA.get('/api/v1/assessments?mine=true')).body.meta.total).toBe(1);
    expect((await prof2A.get('/api/v1/assessments')).body.meta.total).toBe(0);
  });

  it('saisie seulement ouverte, par l’enseignant affecté ; barème contrôlé ; absent distinct de 0', async () => {
    const entries = [
      { studentId: ids.aminata, state: 'graded', value: '15' },
      { studentId: ids.binta, state: 'absent' },
    ];
    const closed = await profA.put(`/api/v1/assessments/${ids.cc}/grades`).send({ entries });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe('ENTRY_CLOSED');
    expect((await profA.post(`/api/v1/assessments/${ids.cc}/open`)).status).toBe(200);

    const saved = await profA.put(`/api/v1/assessments/${ids.cc}/grades`).send({ entries });
    expect(saved.status).toBe(200);
    expect(saved.body.saved).toBe(2);
    const rows = saved.body.sheet.students as {
      studentId: string;
      state: string;
      value: string | null;
    }[];
    expect(rows.find((s) => s.studentId === ids.binta)).toMatchObject({
      state: 'absent',
      value: null,
    });
    expect(saved.body.sheet.stats).toMatchObject({ count: 1, mean: '15' });

    const over = await profA
      .put(`/api/v1/assessments/${ids.cc}/grades`)
      .send({ entries: [{ studentId: ids.binta, state: 'graded', value: '21' }] });
    expect(over.body.saved).toBe(0);
    expect(over.body.errors[0].message).toMatch(/dépasse le barème/);
    // Virgule acceptée, effacement d'une saisie erronée puis nouvelle saisie.
    await profA
      .put(`/api/v1/assessments/${ids.cc}/grades`)
      .send({ entries: [{ studentId: ids.binta, state: 'graded', value: '9,5' }] });
    await profA
      .put(`/api/v1/assessments/${ids.cc}/grades`)
      .send({ entries: [{ studentId: ids.binta, state: 'graded', clear: true }] });
    expect(
      (await sheetOf(profA, ids.cc)).students.find((s) => s.studentId === ids.binta)!.state,
    ).toBeNull();
    await profA.put(`/api/v1/assessments/${ids.cc}/grades`).send({ entries });

    // Le DG lit mais ne saisit pas (seul l'enseignant affecté saisit) ; l'autre enseignant ne voit rien.
    expect((await dgA.put(`/api/v1/assessments/${ids.cc}/grades`).send({ entries })).status).toBe(
      403,
    );
    expect((await prof2A.get(`/api/v1/assessments/${ids.cc}/sheet`)).status).toBe(404);
  });

  it('import Excel : matricules de la classe, ABS, lignes en erreur signalées', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Notes');
    ws.addRow(['Matricule', 'Nom', 'Prénom', 'Note', 'Commentaire']);
    ws.addRow([matricules.aminata, 'Ndiaye', 'Aminata', '16,5', 'Très bien']);
    ws.addRow([matricules.binta, 'Sarr', 'Binta', 'ABS', '']);
    ws.addRow(['INCONNU-1', 'X', 'Y', '12', '']);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const res = await profA
      .post(`/api/v1/assessments/${ids.cc}/grades/import`)
      .attach('file', buffer, 'notes.xlsx');
    expect(res.status).toBe(200);
    expect(res.body.saved).toBe(2);
    expect(res.body.errors).toEqual([
      { row: 4, message: expect.stringMatching(/Matricule inconnu/) },
    ]);
    const aminata = res.body.sheet.students.find(
      (s: { studentId: string }) => s.studentId === ids.aminata,
    );
    expect(aminata).toMatchObject({ value: '16.5', comment: 'Très bien' });
    // Modèle exporté : une ligne par étudiant.
    const exported = await profA.get(`/api/v1/assessments/${ids.cc}/grades/export`).buffer(true);
    expect(exported.status).toBe(200);
    // On revient à 15 pour la suite (moyennes).
    await profA
      .put(`/api/v1/assessments/${ids.cc}/grades`)
      .send({ entries: [{ studentId: ids.aminata, state: 'graded', value: '15' }] });
  });
});

describe('validation, verrouillage et moyennes', () => {
  it('validation après clôture ; notes verrouillées (API et base) ; moyennes selon la règle', async () => {
    const early = await deA.post(`/api/v1/assessments/${ids.cc}/validate`);
    expect(early.status).toBe(409);
    expect((await profA.post(`/api/v1/assessments/${ids.cc}/validate`)).status).toBe(403);
    expect((await profA.post(`/api/v1/assessments/${ids.cc}/close`)).status).toBe(200);
    const ok = await deA.post(`/api/v1/assessments/${ids.cc}/validate`);
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('validated');
    expect((await sheetOf(deA, ids.cc)).students.every((s) => s.locked)).toBe(true);

    const locked = await profA
      .put(`/api/v1/assessments/${ids.cc}/grades`)
      .send({ entries: [{ studentId: ids.aminata, state: 'graded', value: '20' }] });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('GRADES_LOCKED');
    // Même sans passer par l'API, la base refuse la modification d'une note verrouillée.
    const grade = await fx.owner.grade.findFirst({
      where: { assessmentId: ids.cc, studentId: ids.aminata },
    });
    await expect(
      fx.owner.grade.update({ where: { id: grade!.id }, data: { value: '20' } }),
    ).rejects.toThrow(/verrouillée/);
    await expect(fx.owner.grade.delete({ where: { id: grade!.id } })).rejects.toThrow(
      /verrouillée/,
    );

    // Examen (60 %) : 10 pour Aminata, Binta absente.
    const exam = await profA.post('/api/v1/assessments').send({
      classId: ids.class,
      subjectId: ids.subject,
      title: 'Examen',
      type: 'exam',
      component: 'exam',
      gradeScaleId: ids.on10,
      coefficient: '1',
    });
    ids.exam = exam.body.id;
    await profA.post(`/api/v1/assessments/${ids.exam}/open`);
    await profA.put(`/api/v1/assessments/${ids.exam}/grades`).send({
      entries: [
        { studentId: ids.aminata, state: 'graded', value: '5' }, // 5/10 = 10/20
        { studentId: ids.binta, state: 'absent' },
      ],
    });
    await profA.post(`/api/v1/assessments/${ids.exam}/close`);
    expect((await dgA.post(`/api/v1/assessments/${ids.exam}/validate`)).status).toBe(200);

    const averages = await profA.get(
      `/api/v1/subject-averages?classId=${ids.class}&subjectId=${ids.subject}`,
    );
    expect(averages.status).toBe(200);
    const aminata = averages.body.find((a: { studentId: string }) => a.studentId === ids.aminata);
    // 15 × 0,4 + 10 × 0,6 = 12
    expect(aminata).toMatchObject({
      average: '12',
      status: 'validated',
      ruleName: 'LMD',
      ruleVersion: 1,
      components: { cc: '15', exam: '10' },
    });
    const binta = averages.body.find((a: { studentId: string }) => a.studentId === ids.binta);
    expect(binta).toMatchObject({
      average: '0',
      status: 'failed',
      components: { cc: 'ABS', exam: 'ABS' },
    });
    const events = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, type: 'grades.averages_computed' },
    });
    expect(events).toBe(2);
  });

  it('correction tracée : demandée par l’enseignant, approuvée par la direction, moyenne recalculée', async () => {
    const grade = await fx.owner.grade.findFirst({
      where: { assessmentId: ids.exam, studentId: ids.aminata },
    });
    const same = await profA
      .post('/api/v1/grade-corrections')
      .send({ gradeId: grade!.id, state: 'graded', value: '5', reason: 'Erreur' });
    expect(same.status).toBe(409);
    const req = await profA.post('/api/v1/grade-corrections').send({
      gradeId: grade!.id,
      state: 'graded',
      value: '7',
      reason: 'Erreur de report : 7 sur la copie.',
    });
    expect(req.status).toBe(201);
    expect(req.body).toMatchObject({
      old: '5',
      new: '7',
      status: 'pending',
      studentName: 'Ndiaye Aminata',
    });
    ids.correction = req.body.id;
    const twice = await profA
      .post('/api/v1/grade-corrections')
      .send({ gradeId: grade!.id, state: 'graded', value: '8', reason: 'x' });
    expect(twice.body.error.code).toBe('CORRECTION_PENDING');
    expect(
      (
        await prof2A
          .post('/api/v1/grade-corrections')
          .send({ gradeId: grade!.id, state: 'absent', reason: 'x' })
      ).status,
    ).toBe(404);
    expect(
      (
        await profA
          .post(`/api/v1/grade-corrections/${ids.correction}/review`)
          .send({ status: 'approved' })
      ).status,
    ).toBe(403);
    expect(
      (
        await deA
          .post(`/api/v1/grade-corrections/${ids.correction}/review`)
          .send({ status: 'rejected' })
      ).status,
    ).toBe(400);

    const ok = await deA
      .post(`/api/v1/grade-corrections/${ids.correction}/review`)
      .send({ status: 'approved' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status: 'approved', old: '5', new: '7' });
    const after = await fx.owner.grade.findUnique({ where: { id: grade!.id } });
    expect(after!.value!.toString()).toBe('7');
    expect(after!.lockedAt).not.toBeNull();
    // 15 × 0,4 + 14 × 0,6 = 14,4
    const averages = await deA.get(
      `/api/v1/subject-averages?classId=${ids.class}&subjectId=${ids.subject}`,
    );
    expect(
      averages.body.find((a: { studentId: string }) => a.studentId === ids.aminata).average,
    ).toBe('14.4');
    const audit = await fx.owner.auditLog.findFirst({
      where: { institutionId: A.id, action: 'grades.correction.approved' },
    });
    expect(audit).toBeTruthy();
    // Une demande examinée est figée en base.
    await expect(
      fx.owner.gradeCorrection.update({ where: { id: ids.correction }, data: { reason: 'x' } }),
    ).rejects.toThrow(/examinée/);
    // L'enseignant voit ses demandes ; la direction toutes.
    expect((await profA.get('/api/v1/grade-corrections')).body.meta.total).toBe(1);
  });

  it('nouvelle version de la règle : le recalcul applique la nouvelle version', async () => {
    const half = structuredClone(
      GRADING_PRESETS.lmd_compensation.config,
    ) as unknown as GradingConfig;
    half.assessments = [
      { key: 'cc', label: 'Contrôle continu', weight: 50 },
      { key: 'exam', label: 'Examen', weight: 50 },
    ];
    const v2 = await dgA.post('/api/v1/grading-rules').send({
      scope: 'institution',
      name: 'LMD',
      config: half,
      changeNote: 'CC et examen à parts égales',
    });
    expect(v2.status).toBe(201);
    expect(
      (
        await profA
          .post('/api/v1/subject-averages/recompute')
          .send({ classId: ids.class, subjectId: ids.subject })
      ).status,
    ).toBe(403);
    const res = await deA
      .post('/api/v1/subject-averages/recompute')
      .send({ classId: ids.class, subjectId: ids.subject });
    expect(res.body.students).toBe(2);
    const averages = await deA.get(
      `/api/v1/subject-averages?classId=${ids.class}&subjectId=${ids.subject}`,
    );
    const aminata = averages.body.find((a: { studentId: string }) => a.studentId === ids.aminata);
    expect(aminata).toMatchObject({ average: '14.5', ruleVersion: 2 });
  });
});

describe('fiche étudiant', () => {
  it('l’étudiante voit ses notes validées, jamais celles d’une autre ; la direction voit tout', async () => {
    // Une évaluation encore ouverte n'apparaît pas à l'étudiante.
    const draft = await profA.post('/api/v1/assessments').send({
      classId: ids.class,
      subjectId: ids.subject,
      title: 'Interrogation',
      type: 'quiz',
      component: 'cc',
      gradeScaleId: ids.abc,
      coefficient: '1',
    });
    await profA.post(`/api/v1/assessments/${draft.body.id}/open`);
    const level = await profA
      .put(`/api/v1/assessments/${draft.body.id}/grades`)
      .send({ entries: [{ studentId: ids.aminata, state: 'graded', levelCode: 'b' }] });
    expect(
      level.body.sheet.students.find((s: { studentId: string }) => s.studentId === ids.aminata)
        .levelCode,
    ).toBe('B');
    const bad = await profA
      .put(`/api/v1/assessments/${draft.body.id}/grades`)
      .send({ entries: [{ studentId: ids.binta, state: 'graded', levelCode: 'Z' }] });
    expect(bad.body.errors[0].message).toMatch(/Niveau inconnu/);

    const own = await studentA.get(`/api/v1/students/${ids.aminata}/grades`);
    expect(own.status).toBe(200);
    const subject = own.body.subjects[0];
    expect(subject.grades.map((g: { title: string }) => g.title).sort()).toEqual([
      'Devoir 1',
      'Examen',
    ]);
    expect(subject.average.average).toBe('14.5');
    expect((await studentA.get(`/api/v1/students/${ids.binta}/grades`)).status).toBe(404);
    expect((await studentA.get(`/api/v1/assessments/${ids.cc}`)).status).toBe(404);

    const full = await dgA.get(`/api/v1/students/${ids.aminata}/grades`);
    expect(full.body.subjects[0].grades).toHaveLength(3);
  });
});

describe('sessions d’examen', () => {
  it('session, épreuve planifiée, candidats, exclusion motivée, émargement et convocation', async () => {
    expect(
      (
        await profA
          .post('/api/v1/exam-sessions')
          .send({ name: 'x', kind: 'normal', startDate: day(1), endDate: day(5) })
      ).status,
    ).toBe(403);
    const session = await deA.post('/api/v1/exam-sessions').send({
      name: 'Session 1',
      kind: 'normal',
      startDate: day(10),
      endDate: day(20),
    });
    expect(session.status).toBe(201);
    const id = session.body.id as string;
    const outside = await deA.post(`/api/v1/exam-sessions/${id}/papers`).send({
      classId: ids.class,
      subjectId: ids.subject,
      component: 'exam',
      gradeScaleId: ids.on20,
      date: day(30),
      startTime: '08:00',
      endTime: '10:00',
    });
    expect(outside.body.error.code).toBe('OUTSIDE_SESSION');
    const paper = await deA.post(`/api/v1/exam-sessions/${id}/papers`).send({
      classId: ids.class,
      subjectId: ids.subject,
      component: 'exam',
      gradeScaleId: ids.on20,
      date: day(12),
      startTime: '08:00',
      endTime: '10:00',
      roomId: ids.room,
      supervisorIds: [ids.sy],
    });
    expect(paper.status).toBe(201);
    const p = paper.body.paperList[0];
    expect(p).toMatchObject({
      subjectName: 'Analyse 1',
      startTime: '08:00',
      endTime: '10:00',
      roomName: 'Amphi',
      supervisors: [{ id: ids.sy, name: expect.stringMatching(/Sy/) }],
    });
    // L'épreuve est une évaluation de la session, saisie ensuite par l'enseignant affecté.
    const assessment = await profA.get(`/api/v1/assessments/${p.assessmentId}`);
    expect(assessment.body).toMatchObject({ examSessionId: id, type: 'exam', retake: false });

    const gen = await deA.post(`/api/v1/exam-sessions/${id}/candidates/generate`);
    expect(gen.body).toEqual({ added: 2, total: 2 });
    expect((await deA.post(`/api/v1/exam-sessions/${id}/candidates/generate`)).body.added).toBe(0);
    const list = await deA.get(`/api/v1/exam-sessions/${id}/candidates`);
    const binta = list.body.find((c: { studentId: string }) => c.studentId === ids.binta);
    expect((await deA.post(`/api/v1/exam-candidates/${binta.id}/exclude`).send({})).status).toBe(
      400,
    );
    const excluded = await deA
      .post(`/api/v1/exam-candidates/${binta.id}/exclude`)
      .send({ reason: 'Inscription pédagogique incomplète' });
    expect(excluded.body).toMatchObject({ excluded: true });
    expect((await deA.get(`/api/v1/exam-sessions/${id}`)).body.candidates).toBe(1);

    const sheet = await deA.get(`/api/v1/exam-papers/${p.id}/attendance-sheet.pdf`).buffer(true);
    expect(sheet.status).toBe(200);
    expect(sheet.headers['content-type']).toBe('application/pdf');
    const conv = await deA.get(`/api/v1/exam-sessions/${id}/convocations.pdf`).buffer(true);
    expect(conv.status).toBe(200);
    expect((await profA.get(`/api/v1/exam-papers/${p.id}/attendance-sheet.pdf`)).status).toBe(403);
  });
});

describe('isolation et refus', () => {
  it('un autre établissement ne voit rien (404)', async () => {
    expect((await dgB.get(`/api/v1/assessments/${ids.cc}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/assessments/${ids.cc}/sheet`)).status).toBe(404);
    expect((await dgB.post(`/api/v1/assessments/${ids.exam}/validate`)).status).toBe(404);
    expect(
      (
        await dgB
          .post(`/api/v1/grade-corrections/${ids.correction}/review`)
          .send({ status: 'approved' })
      ).status,
    ).toBe(404);
    expect((await dgB.get(`/api/v1/students/${ids.aminata}/grades`)).status).toBe(404);
    expect((await dgB.get('/api/v1/assessments')).body.meta.total).toBe(0);
    expect((await dgB.get('/api/v1/grade-scales')).body).toEqual([]);
  });

  it('l’étudiant ne crée ni ne saisit (403)', async () => {
    expect((await studentA.post('/api/v1/assessments').send({})).status).toBe(403);
    expect(
      (await studentA.put(`/api/v1/assessments/${ids.cc}/grades`).send({ entries: [] })).status,
    ).toBe(403);
    expect((await studentA.post('/api/v1/grade-corrections').send({})).status).toBe(403);
  });
});

describe('réclamations des étudiants (D-108)', () => {
  it('l’étudiante réclame, l’enseignant répond, la direction approuve la correction', async () => {
    const own = await studentA.get(`/api/v1/students/${ids.aminata}/grades`);
    const line = own.body.subjects[0].grades.find(
      (g: { assessmentId: string }) => g.assessmentId === ids.cc,
    );
    expect(line).toMatchObject({ canClaim: true, claim: null });

    // Seule l'étudiante concernée réclame ; la direction ne réclame pas à sa place.
    expect(
      (await dgA.post('/api/v1/grade-claims').send({ assessmentId: ids.cc, reason: 'x' })).body
        .error.code,
    ).toBe('NOT_STUDENT');
    const claim = await studentA
      .post('/api/v1/grade-claims')
      .send({ assessmentId: ids.cc, reason: 'Une question n’a pas été comptée.' });
    expect(claim.status).toBe(201);
    expect(claim.body).toMatchObject({
      status: 'pending',
      studentName: 'Ndiaye Aminata',
      grade: expect.stringContaining('15'),
      canRespond: false,
    });
    const again = await studentA
      .post('/api/v1/grade-claims')
      .send({ assessmentId: ids.cc, reason: 'Encore' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('CLAIM_PENDING');
    const after = await studentA.get(`/api/v1/students/${ids.aminata}/grades`);
    expect(
      after.body.subjects[0].grades.find(
        (g: { assessmentId: string }) => g.assessmentId === ids.cc,
      ),
    ).toMatchObject({ canClaim: false, claim: { status: 'pending' } });
    const submitted = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, type: 'grades.claim_submitted' },
    });
    expect(submitted).toBe(1);

    // L'enseignant de la matière la voit ; un autre enseignant ni ne la voit ni n'y répond.
    const mine = await profA.get('/api/v1/grade-claims?status=pending');
    expect(mine.body.meta.total).toBe(1);
    expect(mine.body.data[0].canRespond).toBe(true);
    expect((await prof2A.get('/api/v1/grade-claims')).body.meta.total).toBe(0);
    expect(
      (
        await prof2A
          .post(`/api/v1/grade-claims/${claim.body.id}/respond`)
          .send({ decision: 'rejected', response: 'Non' })
      ).status,
    ).toBe(404);
    expect(
      (
        await studentA
          .post(`/api/v1/grade-claims/${claim.body.id}/respond`)
          .send({ decision: 'rejected', response: 'Non' })
      ).status,
    ).toBe(403);
    // Fondée sans nouvelle note : refusé.
    expect(
      (
        await profA
          .post(`/api/v1/grade-claims/${claim.body.id}/respond`)
          .send({ decision: 'founded', response: 'Exact' })
      ).status,
    ).toBe(400);

    const answered = await profA.post(`/api/v1/grade-claims/${claim.body.id}/respond`).send({
      decision: 'founded',
      response: 'Exact, la question 3 vaut 1 point.',
      state: 'graded',
      value: '16',
    });
    expect(answered.status).toBe(200);
    expect(answered.body).toMatchObject({
      status: 'founded',
      correction: { status: 'pending' },
    });
    const closed = await profA
      .post(`/api/v1/grade-claims/${claim.body.id}/respond`)
      .send({ decision: 'rejected', response: 'Non' });
    expect(closed.body.error.code).toBe('CLAIM_CLOSED');
    // La note ne change qu'à l'approbation de la direction.
    const grade = await fx.owner.grade.findFirst({
      where: { assessmentId: ids.cc, studentId: ids.aminata },
    });
    expect(grade!.value!.toString()).toBe('15');
    const correction = await fx.owner.gradeClaim.findUnique({ where: { id: claim.body.id } });
    const ok = await deA
      .post(`/api/v1/grade-corrections/${correction!.correctionId}/review`)
      .send({ status: 'approved' });
    expect(ok.status).toBe(200);
    const updated = await fx.owner.grade.findUnique({ where: { id: grade!.id } });
    expect(updated!.value!.toString()).toBe('16');

    const seen = await studentA.get(`/api/v1/grade-claims/${claim.body.id}`);
    expect(seen.body).toMatchObject({
      status: 'founded',
      response: 'Exact, la question 3 vaut 1 point.',
      correction: { status: 'approved' },
    });
    const answeredEvents = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, type: 'grades.claim_answered' },
    });
    expect(answeredEvents).toBe(1);
    expect((await dgB.get(`/api/v1/grade-claims/${claim.body.id}`)).status).toBe(404);
    expect((await dgB.get('/api/v1/grade-claims')).body.meta.total).toBe(0);
  });

  it('réclamation non fondée : la note reste, l’étudiante peut réclamer de nouveau', async () => {
    const claim = await studentA
      .post('/api/v1/grade-claims')
      .send({ assessmentId: ids.exam, reason: 'Je pense mériter plus.' });
    expect(claim.status).toBe(201);
    const res = await deA
      .post(`/api/v1/grade-claims/${claim.body.id}/respond`)
      .send({ decision: 'rejected', response: 'Barème appliqué correctement.' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'rejected', correction: null });
    const own = await studentA.get(`/api/v1/students/${ids.aminata}/grades`);
    expect(
      own.body.subjects[0].grades.find(
        (g: { assessmentId: string }) => g.assessmentId === ids.exam,
      ),
    ).toMatchObject({ canClaim: true, claim: { status: 'rejected' } });
  });
});
