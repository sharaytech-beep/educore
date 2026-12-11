/**
 * Tests d'intégration du module 09 (prompt 09, « Tests ») sur PostgreSQL : profils liés aux comptes, contrats sans
 * chevauchement, affectations et policy teacherCanAccess (portée des dossiers étudiants, déclaration d'heures),
 * validation verrouillée, bilan horaire, états de vacation (calcul, paiement, annulation, garanties de la base),
 * isolation (404) et refus (403).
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
let regA: Agent;
let cptA: Agent;
let teacherA: Agent;
let teacher2A: Agent;
let dgB: Agent;
type Key =
  | 'year'
  | 'program'
  | 'level'
  | 'class'
  | 'class2'
  | 'subject'
  | 'student'
  | 'teacherUser'
  | 'teacher2User'
  | 'outsider'
  | 'moussa'
  | 'fatou'
  | 'adjunct'
  | 'assignment'
  | 'assignment2'
  | 'hours1'
  | 'hours2'
  | 'vacation'
  | 'teacherB';
const ids = {} as Record<Key, string>;

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('EnsA');
  B = await fx.institution('EnsB');
  dgA = await signIn(app, fx, await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }));
  regA = await signIn(app, fx, await fx.user('rega', role(A, 'registrar')));
  cptA = await signIn(app, fx, await fx.user('cpta', { ...role(A, 'accountant'), mfa: true }));
  const teacherUser = await fx.user('profa', role(A, 'teacher'));
  ids.teacherUser = teacherUser.id;
  teacherA = await signIn(app, fx, teacherUser);
  const teacher2User = await fx.user('prof2a', role(A, 'teacher'));
  ids.teacher2User = teacher2User.id;
  teacher2A = await signIn(app, fx, teacher2User);
  ids.outsider = (await fx.user('horsa', {})).id;
  dgB = await signIn(app, fx, await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true }));

  ids.year = (
    await dgA
      .post('/api/v1/academic-years')
      .send({ name: '2026-2027', startDate: '2026-10-01', endDate: '2027-07-31' })
  ).body.id;
  expect((await dgA.post(`/api/v1/academic-years/${ids.year}/set-current`)).status).toBe(200);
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
      code: 'SI',
      name: 'Soins infirmiers',
      type: 'professional',
    })
  ).body.id;
  ids.level = (
    await dgA
      .post(`/api/v1/programs/${ids.program}/levels`)
      .send({ code: 'L1', name: 'Licence 1', rank: 1 })
  ).body.id;
  const klass = (code: string) =>
    dgA.post('/api/v1/classes').send({
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      code,
      name: code,
    });
  ids.class = (await klass('SI-L1-A')).body.id;
  ids.class2 = (await klass('SI-L1-B')).body.id;
  ids.subject = (
    await dgA.post('/api/v1/subjects').send({
      code: 'ANA',
      name: 'Anatomie',
      courseTypes: ['lecture', 'tutorial'],
      defaultHours: 30,
    })
  ).body.id;
  const student = await regA.post('/api/v1/students').send({
    student: { lastName: 'Ndiaye', firstName: 'Aminata', sex: 'F' },
    enrollment: {
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      classId: ids.class,
    },
  });
  expect(student.status).toBe(201);
  ids.student = student.body.id;
});

afterAll(async () => {
  await app?.close();
});

describe('profils enseignants', () => {
  it('crée un permanent lié à un compte membre et un vacataire sans compte', async () => {
    const moussa = await dgA.post('/api/v1/teachers').send({
      userId: ids.teacherUser,
      title: 'Dr',
      firstName: 'Moussa',
      lastName: 'Diallo',
      status: 'permanent',
      specialties: ['Anatomie', 'Physiologie'],
      employeeNumber: 'ENS-001',
    });
    expect(moussa.status).toBe(201);
    expect(moussa.body).toMatchObject({ fullName: 'Dr Moussa Diallo', hasAccount: true });
    ids.moussa = moussa.body.id;

    const fatou = await dgA.post('/api/v1/teachers').send({
      userId: ids.teacher2User,
      firstName: 'Fatou',
      lastName: 'Sow',
    });
    expect(fatou.status).toBe(201);
    ids.fatou = fatou.body.id;

    const adjunct = await dgA
      .post('/api/v1/teachers')
      .send({ firstName: 'Ibrahima', lastName: 'Ba', status: 'adjunct' });
    expect(adjunct.status).toBe(201);
    expect(adjunct.body.hasAccount).toBe(false);
    ids.adjunct = adjunct.body.id;
  });

  it('refuse un compte non membre, un compte déjà lié et un matricule en double', async () => {
    const outsider = await dgA
      .post('/api/v1/teachers')
      .send({ userId: ids.outsider, firstName: 'X', lastName: 'Y' });
    expect(outsider.status).toBe(400);
    const twice = await dgA
      .post('/api/v1/teachers')
      .send({ userId: ids.teacherUser, firstName: 'X', lastName: 'Y' });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('USER_ALREADY_TEACHER');
    const number = await dgA
      .post('/api/v1/teachers')
      .send({ employeeNumber: 'ENS-001', firstName: 'X', lastName: 'Y' });
    expect(number.status).toBe(409);
    expect(number.body.error.code).toBe('EMPLOYEE_NUMBER_TAKEN');
  });

  it('un enseignant ne voit que son propre profil (policy)', async () => {
    const list = await teacherA.get('/api/v1/teachers');
    expect(list.status).toBe(200);
    expect(list.body.data.map((t: { id: string }) => t.id)).toEqual([ids.moussa]);
    expect((await teacherA.get(`/api/v1/teachers/${ids.adjunct}`)).status).toBe(404);
    const me = await teacherA.get('/api/v1/teachers/me');
    expect(me.body.id).toBe(ids.moussa);
    // La scolarité voit tout le corps enseignant.
    expect((await regA.get('/api/v1/teachers')).body.meta.total).toBe(3);
  });
});

describe('contrats et disponibilités', () => {
  it('un contrat de vacation exige un taux ; deux contrats ne se chevauchent pas', async () => {
    const noRate = await cptA
      .post(`/api/v1/teachers/${ids.adjunct}/contracts`)
      .send({ type: 'adjunct', startDate: '2026-10-01' });
    expect(noRate.status).toBe(400);
    const ok = await cptA.post(`/api/v1/teachers/${ids.adjunct}/contracts`).send({
      type: 'adjunct',
      startDate: '2026-10-01',
      endDate: '2027-07-31',
      hourlyRate: 7500,
    });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ hourlyRate: 7500, active: true });
    const overlap = await cptA
      .post(`/api/v1/teachers/${ids.adjunct}/contracts`)
      .send({ type: 'adjunct', startDate: '2027-01-01', hourlyRate: 9000 });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('CONTRACT_OVERLAP');
    const decimals = await cptA
      .post(`/api/v1/teachers/${ids.moussa}/contracts`)
      .send({ type: 'permanent', startDate: '2026-01-01', hourlyRate: 1000.5 });
    expect(decimals.status).toBe(400);
    const permanent = await cptA.post(`/api/v1/teachers/${ids.moussa}/contracts`).send({
      type: 'permanent',
      startDate: '2026-01-01',
      hourlyRate: 10000,
      annualHours: 1,
    });
    expect(permanent.status).toBe(201);
  });

  it('l’enseignant gère ses disponibilités, pas celles des autres', async () => {
    const ok = await teacherA.put(`/api/v1/teachers/${ids.moussa}/availability`).send({
      slots: [
        { weekday: 1, start: '08:00', end: '12:00' },
        { weekday: 3, start: '14:00', end: '18:00' },
      ],
    });
    expect(ok.status).toBe(200);
    expect(ok.body.slots).toHaveLength(2);
    expect(ok.body.slots[0]).toMatchObject({ weekday: 1, start: '08:00', end: '12:00' });
    const overlap = await teacherA.put(`/api/v1/teachers/${ids.moussa}/availability`).send({
      slots: [
        { weekday: 1, start: '08:00', end: '12:00' },
        { weekday: 1, start: '11:00', end: '13:00' },
      ],
    });
    expect(overlap.status).toBe(400);
    const other = await teacherA
      .put(`/api/v1/teachers/${ids.adjunct}/availability`)
      .send({ slots: [] });
    expect(other.status).toBe(404);
    const off = await teacherA.post(`/api/v1/teachers/${ids.moussa}/unavailabilities`).send({
      startsAt: '2027-02-01T08:00:00+00:00',
      endsAt: '2027-02-03T18:00:00+00:00',
      reason: 'Colloque',
    });
    expect(off.status).toBe(201);
    expect(off.body.unavailabilities).toHaveLength(1);
  });
});

describe('affectations et policy teacherCanAccess', () => {
  it('sans affectation, l’enseignant ne voit aucun dossier étudiant', async () => {
    const res = await teacherA.get('/api/v1/students');
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(0);
  });

  it('affecte une matière dans une classe ; refuse le doublon', async () => {
    const res = await dgA.post('/api/v1/teaching-assignments').send({
      teacherId: ids.moussa,
      subjectId: ids.subject,
      classId: ids.class,
      courseType: 'lecture',
      plannedHours: 30,
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ planned: 30, done: 0, remaining: 30, className: 'SI-L1-A' });
    ids.assignment = res.body.id;
    const dup = await dgA.post('/api/v1/teaching-assignments').send({
      teacherId: ids.moussa,
      subjectId: ids.subject,
      classId: ids.class,
      courseType: 'lecture',
      plannedHours: 10,
    });
    expect(dup.status).toBe(409);
    const adj = await dgA.post('/api/v1/teaching-assignments').send({
      teacherId: ids.adjunct,
      subjectId: ids.subject,
      classId: ids.class2,
      courseType: 'tutorial',
      plannedHours: 20,
    });
    expect(adj.status).toBe(201);
    ids.assignment2 = adj.body.id;
  });

  it('l’enseignant voit les étudiants de ses classes uniquement', async () => {
    const mine = await teacherA.get('/api/v1/students');
    expect(mine.body.data.map((s: { id: string }) => s.id)).toEqual([ids.student]);
    expect((await teacher2A.get('/api/v1/students')).body.meta.total).toBe(0);
    expect((await teacher2A.get(`/api/v1/students/${ids.student}`)).status).toBe(404);
    const assignments = await teacherA.get('/api/v1/teaching-assignments');
    expect(assignments.body.data.map((a: { id: string }) => a.id)).toEqual([ids.assignment]);
    expect((await teacherA.get(`/api/v1/teaching-assignments/${ids.assignment2}`)).status).toBe(
      404,
    );
  });

  it('déclare des heures sur ses affectations seulement, jamais dans le futur', async () => {
    const ok = await teacherA
      .post('/api/v1/teaching-hours')
      .send({ assignmentId: ids.assignment, sessionDate: '2026-11-03', minutes: 120 });
    expect(ok.status).toBe(201);
    expect(ok.body.status).toBe('pending');
    ids.hours1 = ok.body.id;
    const other = await teacherA
      .post('/api/v1/teaching-hours')
      .send({ assignmentId: ids.assignment2, sessionDate: '2026-11-03', minutes: 60 });
    expect(other.status).toBe(404);
    const future = await teacherA
      .post('/api/v1/teaching-hours')
      .send({ assignmentId: ids.assignment, sessionDate: '2099-01-01', minutes: 60 });
    expect(future.status).toBe(400);
    // La direction des études déclare pour un vacataire.
    const dg = await dgA
      .post('/api/v1/teaching-hours')
      .send({ assignmentId: ids.assignment2, sessionDate: '2026-11-04', minutes: 90 });
    expect(dg.status).toBe(201);
    ids.hours2 = dg.body.id;
  });

  it('fin d’affectation : l’enseignant perd l’accès à la classe', async () => {
    const temp = await dgA.post('/api/v1/teaching-assignments').send({
      teacherId: ids.fatou,
      subjectId: ids.subject,
      classId: ids.class,
      courseType: 'tutorial',
      plannedHours: 10,
    });
    expect((await teacher2A.get('/api/v1/students')).body.meta.total).toBe(1);
    expect((await dgA.post(`/api/v1/teaching-assignments/${temp.body.id}/end`)).status).toBe(200);
    expect((await teacher2A.get('/api/v1/students')).body.meta.total).toBe(0);
  });
});

describe('validation des heures et bilan', () => {
  it('le rejet exige un motif ; la validation verrouille', async () => {
    const noReason = await dgA
      .post('/api/v1/teaching-hours/review')
      .send({ ids: [ids.hours1], decision: 'rejected' });
    expect(noReason.status).toBe(400);
    const ok = await dgA
      .post('/api/v1/teaching-hours/review')
      .send({ ids: [ids.hours1, ids.hours2], decision: 'validated' });
    expect(ok.status).toBe(200);
    expect(ok.body.updated).toBe(2);
    const again = await dgA
      .post('/api/v1/teaching-hours/review')
      .send({ ids: [ids.hours1], decision: 'rejected', note: 'Erreur' });
    expect(again.status).toBe(409);
    await expect(
      fx.owner.teachingHours.update({ where: { id: ids.hours1 }, data: { minutes: 600 } }),
    ).rejects.toThrow();
    await expect(fx.owner.teachingHours.delete({ where: { id: ids.hours1 } })).rejects.toThrow();
  });

  it('bilan : prévu, fait, restant et heures complémentaires au-delà du service', async () => {
    const res = await teacherA.get(`/api/v1/teachers/${ids.moussa}/workload`);
    expect(res.status).toBe(200);
    expect(res.body.total).toMatchObject({ planned: 30, done: 2, remaining: 28 });
    expect(res.body.serviceHours).toBe(1);
    expect(res.body.overtime).toBe(1);
  });
});

describe('états de vacation', () => {
  it('calcule taux × heures payables (vacataire et heures complémentaires)', async () => {
    const adj = await dgA
      .post('/api/v1/teacher-vacations/preview')
      .send({ teacherId: ids.adjunct, periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    expect(adj.status).toBe(200);
    expect(adj.body).toMatchObject({ billableMinutes: 90, amount: 11250 });
    const perm = await dgA
      .post('/api/v1/teacher-vacations/preview')
      .send({ teacherId: ids.moussa, periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    // 2 h faites, 1 h de service : 1 h payée à 10 000 FCFA.
    expect(perm.body).toMatchObject({ billableMinutes: 60, amount: 10000 });
  });

  it('valide un état numéroté, une seule fois pour les mêmes heures', async () => {
    const res = await dgA
      .post('/api/v1/teacher-vacations')
      .send({ teacherId: ids.adjunct, periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    expect(res.status).toBe(201);
    expect(res.body.reference).toMatch(/^VAC-\d{4}-\d{5}$/);
    expect(res.body).toMatchObject({ amount: 11250, minutes: 90, status: 'validated' });
    ids.vacation = res.body.id;
    const twice = await dgA
      .post('/api/v1/teacher-vacations')
      .send({ teacherId: ids.adjunct, periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('NOTHING_TO_PAY');
    const hours = await dgA.get(`/api/v1/teaching-hours?teacherId=${ids.adjunct}`);
    expect(hours.body.data[0].vacationReference).toBe(res.body.reference);
  });

  it('annulation avec motif : les heures redeviennent payables', async () => {
    expect(
      (await dgA.post(`/api/v1/teacher-vacations/${ids.vacation}/cancel`).send({})).status,
    ).toBe(400);
    const cancel = await dgA
      .post(`/api/v1/teacher-vacations/${ids.vacation}/cancel`)
      .send({ reason: 'Période erronée' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe('cancelled');
    const redo = await dgA
      .post('/api/v1/teacher-vacations')
      .send({ teacherId: ids.adjunct, periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    expect(redo.status).toBe(201);
    ids.vacation = redo.body.id;
  });

  it('la comptabilité constate le paiement ; un état payé est figé', async () => {
    const pay = await cptA
      .post(`/api/v1/teacher-vacations/${ids.vacation}/pay`)
      .send({ paymentReference: 'VIR-2026-118' });
    expect(pay.status).toBe(200);
    expect(pay.body).toMatchObject({ status: 'paid', paymentReference: 'VIR-2026-118' });
    const cancel = await dgA
      .post(`/api/v1/teacher-vacations/${ids.vacation}/cancel`)
      .send({ reason: 'Trop tard' });
    expect(cancel.status).toBe(409);
    await expect(
      fx.owner.teacherVacation.update({ where: { id: ids.vacation }, data: { amount: 1n } }),
    ).rejects.toThrow();
    await expect(
      fx.owner.teacherVacation.delete({ where: { id: ids.vacation } }),
    ).rejects.toThrow();
  });

  it('un enseignant ne voit que ses propres états de vacation', async () => {
    const mine = await teacherA.get('/api/v1/teacher-vacations');
    expect(mine.status).toBe(200);
    expect(mine.body.meta.total).toBe(0);
    expect((await teacherA.get(`/api/v1/teacher-vacations/${ids.vacation}`)).status).toBe(404);
  });
});

describe('isolation et refus', () => {
  it('un autre établissement ne voit rien (404)', async () => {
    const b = await dgB.post('/api/v1/teachers').send({ firstName: 'Awa', lastName: 'Fall' });
    expect(b.status).toBe(201);
    ids.teacherB = b.body.id;
    expect((await dgB.get(`/api/v1/teachers/${ids.moussa}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/teaching-assignments/${ids.assignment}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/teacher-vacations/${ids.vacation}`)).status).toBe(404);
    expect((await dgB.get('/api/v1/teachers')).body.meta.total).toBe(1);
    expect((await dgA.get(`/api/v1/teachers/${ids.teacherB}`)).status).toBe(404);
    const cross = await dgB.post('/api/v1/teaching-assignments').send({
      teacherId: ids.teacherB,
      subjectId: ids.subject,
      classId: ids.class,
      courseType: 'lecture',
      plannedHours: 5,
    });
    expect(cross.status).toBe(404);
  });

  it('un rôle non autorisé reçoit 403', async () => {
    expect(
      (await regA.post('/api/v1/teachers').send({ firstName: 'X', lastName: 'Y' })).status,
    ).toBe(403);
    expect(
      (
        await teacherA
          .post('/api/v1/teaching-hours/review')
          .send({ ids: [ids.hours1], decision: 'validated' })
      ).status,
    ).toBe(403);
    expect(
      (
        await cptA
          .post('/api/v1/teacher-vacations')
          .send({ teacherId: ids.adjunct, periodStart: '2026-11-01', periodEnd: '2026-11-30' })
      ).status,
    ).toBe(403);
    expect((await regA.get('/api/v1/teacher-vacations')).status).toBe(403);
    expect(
      (
        await teacherA.post('/api/v1/teaching-assignments').send({
          teacherId: ids.moussa,
          subjectId: ids.subject,
          classId: ids.class2,
          courseType: 'lecture',
          plannedHours: 5,
        })
      ).status,
    ).toBe(403);
  });
});
