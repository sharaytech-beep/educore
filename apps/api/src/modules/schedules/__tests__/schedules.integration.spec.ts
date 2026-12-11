/**
 * Tests d'intégration du module 10 (prompt 10, « Tests ») sur PostgreSQL : séries hebdomadaires en heure de Dakar,
 * chaque type de conflit (salle, enseignant, classe, réservation, capacité forcée avec motif), exceptions (déplacement,
 * annulation), séance faite → heures à valider (module 09), garanties de la base, portée des calendriers, export iCal,
 * réservations de salles, isolation (404) et refus (403).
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
let profA: Agent;
let prof2A: Agent;
let studentA: Agent;
let dgB: Agent;
type Key =
  | 'year'
  | 'class'
  | 'class2'
  | 'subject'
  | 'subject2'
  | 'room'
  | 'room2'
  | 'small'
  | 'sy'
  | 'ba'
  | 'syA'
  | 'syB'
  | 'baA'
  | 'baAsubject'
  | 'schedule'
  | 'schedule2'
  | 'series'
  | 'session'
  | 'past';
const ids = {} as Record<Key, string>;

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

const monday = { weekday: 1, startTime: '08:00', endTime: '10:00' };

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('EdtA');
  B = await fx.institution('EdtB');
  dgA = await signIn(app, fx, await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }));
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
      .send({ name: '2026-2027', startDate: '2026-10-01', endDate: '2027-07-31' })
  ).body.id;
  await dgA.post(`/api/v1/academic-years/${ids.year}/set-current`);
  const degree = await dgA.post('/api/v1/degrees').send({
    code: 'LIC',
    name: 'Licence',
    system: 'lmd',
    periodKind: 'semester',
    periodsPerLevel: 2,
  });
  const program = (
    await dgA
      .post('/api/v1/programs')
      .send({ degreeId: degree.body.id, code: 'GL', name: 'Génie logiciel', type: 'professional' })
  ).body.id;
  const level = (
    await dgA.post(`/api/v1/programs/${program}/levels`).send({ code: 'L1', name: 'L1', rank: 1 })
  ).body.id;
  const klass = (code: string) =>
    dgA
      .post('/api/v1/classes')
      .send({ academicYearId: ids.year, programId: program, levelId: level, code, name: code });
  ids.class = (await klass('GL-L1-A')).body.id;
  ids.class2 = (await klass('GL-L1-B')).body.id;
  const subject = (code: string, name: string) =>
    dgA.post('/api/v1/subjects').send({ code, name, courseTypes: ['lecture'] });
  ids.subject = (await subject('ALG1', 'Algorithmique')).body.id;
  ids.subject2 = (await subject('MATH1', 'Mathématiques')).body.id;
  const campus = (await dgA.post('/api/v1/campuses').send({ code: 'DKR', name: 'Dakar' })).body.id;
  const room = (name: string, capacity: number) =>
    dgA.post('/api/v1/rooms').send({ campusId: campus, name, type: 'classroom', capacity });
  ids.room = (await room('A101', 40)).body.id;
  ids.room2 = (await room('A102', 40)).body.id;
  ids.small = (await room('Box', 1)).body.id;

  const teacher = async (userId: string, firstName: string, lastName: string) =>
    (await dgA.post('/api/v1/teachers').send({ userId, firstName, lastName })).body.id as string;
  ids.sy = await teacher(profUser.id, 'Ousmane', 'Sy');
  ids.ba = await teacher(prof2User.id, 'Mariama', 'Ba');
  const assign = async (teacherId: string, classId: string, subjectId: string) =>
    (
      await dgA.post('/api/v1/teaching-assignments').send({
        teacherId,
        classId,
        subjectId,
        courseType: 'lecture',
        plannedHours: 30,
      })
    ).body.id as string;
  ids.syA = await assign(ids.sy, ids.class, ids.subject);
  ids.syB = await assign(ids.sy, ids.class2, ids.subject);
  ids.baA = await assign(ids.ba, ids.class, ids.subject2);
  ids.baAsubject = await assign(ids.ba, ids.class, ids.subject);

  for (const [last, first, user] of [
    ['Ndiaye', 'Aminata', studentUser.id],
    ['Sarr', 'Binta', null],
  ] as const) {
    const s = await dgA.post('/api/v1/students').send({
      student: { lastName: last, firstName: first, sex: 'F' },
      enrollment: {
        academicYearId: ids.year,
        programId: program,
        levelId: level,
        classId: ids.class,
      },
    });
    if (user) await fx.owner.student.update({ where: { id: s.body.id }, data: { userId: user } });
  }
});

afterAll(async () => {
  await app?.close();
});

describe('emplois du temps et séries', () => {
  it('crée l’emploi du temps d’une classe pour l’année, une seule fois', async () => {
    const res = await dgA.post('/api/v1/schedules').send({ classId: ids.class });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'GL-L1-A — 2026-2027',
      startDate: '2026-10-01',
      endDate: '2027-07-31',
    });
    ids.schedule = res.body.id;
    expect((await dgA.post('/api/v1/schedules').send({ classId: ids.class })).status).toBe(409);
    ids.schedule2 = (await dgA.post('/api/v1/schedules').send({ classId: ids.class2 })).body.id;
  });

  it('série du lundi 8 h–10 h : séances matérialisées en heure de Dakar', async () => {
    const res = await dgA.post(`/api/v1/schedules/${ids.schedule}/series`).send({
      ...monday,
      assignmentId: ids.syA,
      roomId: ids.room,
      fromDate: '2027-01-06',
      untilDate: '2027-01-31',
    });
    expect(res.status).toBe(201);
    expect(res.body.warnings).toEqual([]);
    expect(res.body.sessions.map((s: { date: string }) => s.date)).toEqual([
      '2027-01-11',
      '2027-01-18',
      '2027-01-25',
    ]);
    expect(res.body.sessions[0]).toMatchObject({
      startTime: '08:00',
      endTime: '10:00',
      startsAt: '2027-01-11T08:00:00.000Z',
      roomName: 'A101',
      teacherName: 'Ousmane Sy',
    });
    ids.series = res.body.sessions[0].seriesId;
    ids.session = res.body.sessions[0].id;
  });

  it('refuse une affectation d’une autre classe', async () => {
    const res = await dgA
      .post(`/api/v1/schedules/${ids.schedule}/sessions`)
      .send({ assignmentId: ids.syB, date: '2027-01-12', startTime: '08:00', endTime: '09:00' });
    expect(res.status).toBe(400);
  });
});

describe('conflits', () => {
  it('même salle : bloquant, le contrôle préalable le signale sans rien écrire', async () => {
    const body = {
      assignmentId: ids.baA,
      roomId: ids.room,
      date: '2027-01-11',
      startTime: '09:00',
      endTime: '11:00',
    };
    const check = await dgA.post(`/api/v1/schedules/${ids.schedule}/sessions/check`).send(body);
    expect(check.status).toBe(200);
    expect(check.body.conflicts.map((c: { kind: string }) => c.kind)).toEqual(
      expect.arrayContaining(['room', 'class']),
    );
    const res = await dgA.post(`/api/v1/schedules/${ids.schedule}/sessions`).send(body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SCHEDULE_CONFLICT');
  });

  it('même enseignant dans une autre classe : bloquant', async () => {
    const res = await dgA.post(`/api/v1/schedules/${ids.schedule2}/sessions`).send({
      assignmentId: ids.syB,
      roomId: ids.room2,
      date: '2027-01-18',
      startTime: '09:00',
      endTime: '10:00',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.details.conflicts.map((c: { kind: string }) => c.kind)).toEqual([
      'teacher',
    ]);
  });

  it('même classe avec un autre enseignant : bloquant', async () => {
    const res = await dgA.post(`/api/v1/schedules/${ids.schedule}/sessions`).send({
      assignmentId: ids.baA,
      roomId: ids.room2,
      date: '2027-01-25',
      startTime: '09:30',
      endTime: '10:30',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.details.conflicts.map((c: { kind: string }) => c.kind)).toEqual([
      'class',
    ]);
  });

  it('capacité dépassée : avertissement, forcé avec un motif tracé', async () => {
    const body = {
      assignmentId: ids.baA,
      roomId: ids.small,
      date: '2027-01-12',
      startTime: '08:00',
      endTime: '10:00',
    };
    const warn = await dgA.post(`/api/v1/schedules/${ids.schedule}/sessions`).send(body);
    expect(warn.status).toBe(409);
    expect(warn.body.error.code).toBe('SCHEDULE_WARNINGS');
    expect(warn.body.error.details.canOverride).toBe(true);
    const forced = await dgA
      .post(`/api/v1/schedules/${ids.schedule}/sessions`)
      .send({ ...body, overrideReason: 'Demi-groupe en TP' });
    expect(forced.status).toBe(201);
    expect(forced.body.sessions[0].overrideReason).toBe('Demi-groupe en TP');
    expect(forced.body.sessions[0].warnings[0].kind).toBe('capacity');
  });

  it('la base refuse un chevauchement même sans passer par le service', async () => {
    const s = await fx.owner.scheduleSession.findUniqueOrThrow({ where: { id: ids.session } });
    await expect(
      fx.owner.scheduleSession.create({
        data: {
          institutionId: s.institutionId,
          scheduleId: ids.schedule2,
          assignmentId: ids.syB,
          teacherId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          classId: ids.class2,
          roomId: ids.room,
          startsAt: new Date('2027-01-11T09:00:00Z'),
          endsAt: new Date('2027-01-11T09:30:00Z'),
        },
      }),
    ).rejects.toThrow();
  });
});

describe('exceptions, annulation et séance faite', () => {
  it('déplacer une occurrence en fait une exception et émet schedule.changed', async () => {
    const res = await dgA
      .patch(`/api/v1/schedule-sessions/${ids.session}`)
      .send({ date: '2027-01-13', startTime: '14:00', endTime: '16:00' });
    expect(res.status).toBe(200);
    expect(res.body.sessions[0]).toMatchObject({
      date: '2027-01-13',
      startTime: '14:00',
      isException: true,
    });
    const events = await fx.owner.domainEvent.findMany({
      where: { institutionId: A.id, type: 'schedule.changed' },
    });
    expect(events.some((e) => (e.payload as { change: string }).change === 'moved')).toBe(true);
  });

  it('remplacement par un autre enseignant affecté à la même matière', async () => {
    const res = await dgA
      .patch(`/api/v1/schedule-sessions/${ids.session}`)
      .send({ assignmentId: ids.baAsubject });
    expect(res.status).toBe(200);
    expect(res.body.sessions[0].teacherName).toBe('Mariama Ba');
    const wrong = await dgA
      .patch(`/api/v1/schedule-sessions/${ids.session}`)
      .send({ assignmentId: ids.baA });
    expect(wrong.status).toBe(400);
  });

  it('annulation motivée ; une séance annulée est figée', async () => {
    expect(
      (await dgA.post(`/api/v1/schedule-sessions/${ids.session}/cancel`).send({})).status,
    ).toBe(400);
    const res = await dgA
      .post(`/api/v1/schedule-sessions/${ids.session}/cancel`)
      .send({ reason: 'Enseignant en mission' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    const move = await dgA
      .patch(`/api/v1/schedule-sessions/${ids.session}`)
      .send({ startTime: '08:00', endTime: '09:00' });
    expect(move.status).toBe(409);
    await expect(
      fx.owner.scheduleSession.update({ where: { id: ids.session }, data: { status: 'planned' } }),
    ).rejects.toThrow();
  });

  it('séance faite par son enseignant : heures « à valider » du module 09, une seule fois', async () => {
    const past = await dgA.post(`/api/v1/schedules/${ids.schedule}/sessions`).send({
      assignmentId: ids.syA,
      roomId: ids.room,
      date: '2026-11-02',
      startTime: '08:00',
      endTime: '10:30',
    });
    expect(past.status).toBe(201);
    ids.past = past.body.sessions[0].id;
    const upcoming = await dgA.get(
      `/api/v1/schedule-sessions?from=2027-01-18&to=2027-01-18&classId=${ids.class}`,
    );
    const future = await profA
      .post(`/api/v1/schedule-sessions/${upcoming.body[0].id}/complete`)
      .send({});
    expect(future.status).toBe(409);
    expect(future.body.error.code).toBe('SESSION_NOT_STARTED');
    expect(
      (await prof2A.post(`/api/v1/schedule-sessions/${ids.past}/complete`).send({})).status,
    ).toBe(404);
    const done = await profA
      .post(`/api/v1/schedule-sessions/${ids.past}/complete`)
      .send({ topic: 'Tris' });
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ status: 'done', topic: 'Tris' });
    const hours = await fx.owner.teachingHours.findMany({ where: { scheduleSessionId: ids.past } });
    expect(hours).toHaveLength(1);
    expect(hours[0]).toMatchObject({ minutes: 150, status: 'pending', source: 'schedule' });
    expect(
      (await profA.post(`/api/v1/schedule-sessions/${ids.past}/complete`).send({})).status,
    ).toBe(409);
  });

  it('fin de série : les séances prévues suivantes sont annulées', async () => {
    const res = await dgA
      .post(`/api/v1/schedule-series/${ids.series}/end`)
      .send({ fromDate: '2027-01-20', reason: 'Fin du module' });
    expect(res.status).toBe(200);
    expect(res.body.cancelled).toBe(1);
  });
});

describe('calendriers, exports et réservations', () => {
  it('portée : l’étudiant voit sa classe, un enseignant non affecté ne voit rien', async () => {
    const q = `from=2026-11-01&to=2027-01-31`;
    const student = await studentA.get(`/api/v1/schedule-sessions?${q}`);
    expect(student.status).toBe(200);
    expect(student.body.length).toBeGreaterThan(0);
    expect(student.body.every((s: { classId: string }) => s.classId === ids.class)).toBe(true);
    const prof = await profA.get(`/api/v1/schedule-sessions?${q}&classId=${ids.class2}`);
    expect(prof.status).toBe(200);
    const all = await dgA.get(`/api/v1/schedule-sessions?${q}&includeCancelled=true`);
    expect(all.body.some((s: { status: string }) => s.status === 'cancelled')).toBe(true);
    const outsider = await fx.user('profb', role(A, 'teacher'));
    const lone = await signIn(app, fx, outsider);
    expect((await lone.get(`/api/v1/schedule-sessions?${q}`)).body).toEqual([]);
    expect((await lone.get(`/api/v1/schedules/${ids.schedule}`)).status).toBe(404);
  });

  it('export iCal (UTC) et PDF', async () => {
    const ics = await dgA.get(
      `/api/v1/schedule-sessions/export.ics?from=2026-11-01&to=2026-11-30&classId=${ids.class}`,
    );
    expect(ics.status).toBe(200);
    expect(ics.headers['content-type']).toContain('text/calendar');
    expect(ics.text).toContain('BEGIN:VEVENT');
    expect(ics.text).toContain('DTSTART:20261102T080000Z');
    expect(ics.text).toContain('SUMMARY:Algorithmique — GL-L1-A');
    const pdf = await dgA.get(
      `/api/v1/schedule-sessions/export.pdf?from=2026-11-01&to=2026-11-30&classId=${ids.class}`,
    );
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
  }, 60_000);

  it('réservation de salle : refusée sur un cours, acceptée ailleurs, et bloque ensuite les cours', async () => {
    const busy = await dgA.post('/api/v1/room-bookings').send({
      roomId: ids.room,
      title: 'Soutenance',
      date: '2027-01-18',
      startTime: '09:00',
      endTime: '11:00',
    });
    expect(busy.status).toBe(409);
    expect(busy.body.error.code).toBe('ROOM_BUSY');
    const ok = await dgA.post('/api/v1/room-bookings').send({
      roomId: ids.room2,
      title: 'Conseil pédagogique',
      date: '2027-01-19',
      startTime: '09:00',
      endTime: '11:00',
    });
    expect(ok.status).toBe(201);
    const course = await dgA.post(`/api/v1/schedules/${ids.schedule}/sessions`).send({
      assignmentId: ids.baA,
      roomId: ids.room2,
      date: '2027-01-19',
      startTime: '10:00',
      endTime: '12:00',
    });
    expect(course.status).toBe(409);
    expect(course.body.error.details.conflicts.map((c: { kind: string }) => c.kind)).toEqual([
      'booking',
    ]);
  });
});

describe('isolation et refus', () => {
  it('un autre établissement ne voit rien (404)', async () => {
    expect((await dgB.get(`/api/v1/schedules/${ids.schedule}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/schedule-sessions/${ids.past}`)).status).toBe(404);
    expect((await dgB.get('/api/v1/schedule-sessions?from=2026-11-01&to=2027-01-31')).body).toEqual(
      [],
    );
    expect((await dgB.post('/api/v1/schedules').send({ classId: ids.class })).status).toBe(404);
  });

  it('un rôle non autorisé reçoit 403', async () => {
    expect((await profA.post('/api/v1/schedules').send({ classId: ids.class2 })).status).toBe(403);
    expect(
      (await profA.post(`/api/v1/schedule-sessions/${ids.past}/cancel`).send({ reason: 'x' }))
        .status,
    ).toBe(403);
    expect(
      (await studentA.post(`/api/v1/schedule-sessions/${ids.past}/complete`).send({})).status,
    ).toBe(403);
  });
});
