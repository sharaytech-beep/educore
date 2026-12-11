/**
 * Tests d'intégration du module 11 (prompt 11, « Tests ») sur PostgreSQL : accès limité à l'enseignant affecté,
 * appel et dossier étudiant (scénario 4), verrouillage et correction tracée, QR dynamique (expiré, rejoué, falsifié),
 * justificatifs, seuils d'alerte, surveillance, statistiques, isolation (404) et refus (403).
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
import { qrWindow, signQrToken } from '../attendance-rules';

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
let prof3A: Agent;
let studentA: Agent;
let strangerA: Agent;
let dgB: Agent;
type Key =
  | 'year'
  | 'class'
  | 'class2'
  | 'subject'
  | 'room'
  | 'sy'
  | 'syA'
  | 'schedule'
  | 'aminata'
  | 'binta'
  | 's1'
  | 's2'
  | 'live'
  | 'record'
  | 'justification';
const ids = {} as Record<Key, string>;

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

/** Dates relatives à aujourd'hui (Africa/Dakar = UTC). */
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const yesterday = day(-1);

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('PresA');
  B = await fx.institution('PresB');
  dgA = await signIn(app, fx, await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }));
  const profUser = await fx.user('profa', role(A, 'teacher'));
  profA = await signIn(app, fx, profUser);
  prof3A = await signIn(app, fx, await fx.user('prof3a', role(A, 'teacher')));
  const studentUser = await fx.user('etua', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);
  strangerA = await signIn(app, fx, await fx.user('etub', role(A, 'student')));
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
  ids.subject = (
    await dgA
      .post('/api/v1/subjects')
      .send({ code: 'ALG1', name: 'Algorithmique', courseTypes: ['lecture'] })
  ).body.id;
  const campus = (await dgA.post('/api/v1/campuses').send({ code: 'DKR', name: 'Dakar' })).body.id;
  ids.room = (
    await dgA
      .post('/api/v1/rooms')
      .send({ campusId: campus, name: 'A101', type: 'classroom', capacity: 40 })
  ).body.id;
  ids.sy = (
    await dgA
      .post('/api/v1/teachers')
      .send({ userId: profUser.id, firstName: 'Ousmane', lastName: 'Sy' })
  ).body.id;
  ids.syA = (
    await dgA.post('/api/v1/teaching-assignments').send({
      teacherId: ids.sy,
      classId: ids.class,
      subjectId: ids.subject,
      courseType: 'lecture',
      plannedHours: 60,
    })
  ).body.id;
  for (const [last, first, user, key] of [
    ['Ndiaye', 'Aminata', studentUser.id, 'aminata'],
    ['Sarr', 'Binta', null, 'binta'],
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
    ids[key] = s.body.id;
    if (user) await fx.owner.student.update({ where: { id: s.body.id }, data: { userId: user } });
  }
  ids.schedule = (await dgA.post('/api/v1/schedules').send({ classId: ids.class })).body.id;
  const session = async (date: string, startTime: string, endTime: string) =>
    (
      await dgA.post(`/api/v1/schedules/${ids.schedule}/sessions`).send({
        assignmentId: ids.syA,
        roomId: ids.room,
        date,
        startTime,
        endTime,
      })
    ).body.sessions[0].id as string;
  ids.s1 = await session(yesterday, '08:00', '10:00');
  ids.s2 = await session(yesterday, '14:00', '16:00');
  // Séance en cours (QR) : créée un autre jour puis recalée sur maintenant (le garde-fou l'autorise tant que prévue).
  ids.live = await session(day(-3), '08:00', '09:00');
  const now = Date.now();
  await fx.owner.scheduleSession.update({
    where: { id: ids.live },
    data: { startsAt: new Date(now - 10 * 60_000), endsAt: new Date(now + 50 * 60_000) },
  });
});

afterAll(async () => {
  await app?.close();
});

const roll = (aminata: string, binta = 'present', extra: Record<string, unknown> = {}) => ({
  records: [
    { studentId: ids.aminata, status: aminata, ...extra },
    { studentId: ids.binta, status: binta },
  ],
});

describe('appel par l’enseignant affecté', () => {
  it('feuille d’appel : liste de la classe, rien de saisi', async () => {
    const res = await profA.get(`/api/v1/attendance/sessions/${ids.s1}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ canTake: true, locked: false, attendanceSessionId: null });
    expect(res.body.students.map((s: { lastName: string }) => s.lastName)).toEqual([
      'Ndiaye',
      'Sarr',
    ]);
  });

  it('un enseignant non affecté ne voit pas la séance et ne peut pas faire l’appel (404)', async () => {
    expect((await prof3A.get(`/api/v1/attendance/sessions/${ids.s1}`)).status).toBe(404);
    expect(
      (await prof3A.put(`/api/v1/attendance/sessions/${ids.s1}/records`).send(roll('absent')))
        .status,
    ).toBe(404);
  });

  it('l’appel est enregistré et apparaît dans le dossier de l’étudiant (scénario 4)', async () => {
    const res = await profA
      .put(`/api/v1/attendance/sessions/${ids.s1}/records`)
      .send(roll('absent'));
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ present: 1, absent: 1, late: 0, excused: 0 });
    expect(res.body.takenAt).not.toBeNull();
    ids.record = res.body.students.find(
      (s: { studentId: string }) => s.studentId === ids.aminata,
    ).recordId;

    const file = await dgA.get(`/api/v1/students/${ids.aminata}/attendance`);
    expect(file.status).toBe(200);
    expect(file.body.totals).toMatchObject({ sessions: 1, absent: 1, unjustifiedAbsences: 1 });
    expect(file.body.records[0]).toMatchObject({
      date: yesterday,
      startTime: '08:00',
      subjectName: 'Algorithmique',
      status: 'absent',
    });
    // L'étudiante voit son propre dossier d'absences.
    expect(
      (await studentA.get(`/api/v1/students/${ids.aminata}/attendance`)).body.totals.absent,
    ).toBe(1);
    const events = await fx.owner.domainEvent.findMany({
      where: { institutionId: A.id, type: 'attendance.taken' },
    });
    expect(events).toHaveLength(1);
  });

  it('retard : minutes obligatoires', async () => {
    const res = await profA.put(`/api/v1/attendance/sessions/${ids.s2}/records`).send(roll('late'));
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toContain('lateMinutes');
  });

  it('mes cours du jour', async () => {
    const res = await profA.get(`/api/v1/attendance/my-courses?date=${yesterday}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    const s1 = res.body.find((c: { session: { id: string } }) => c.session.id === ids.s1);
    expect(s1.summary).toEqual({ present: 1, absent: 1, late: 0, excused: 0 });
  });
});

describe('seuils, justificatifs, corrections et verrouillage', () => {
  it('seuil de 2 absences : alerte et événement une seule fois', async () => {
    const t = await dgA.post('/api/v1/attendance/thresholds').send({ maxAbsences: 2 });
    expect(t.status).toBe(201);
    expect((await dgA.post('/api/v1/attendance/thresholds').send({ maxLates: 3 })).status).toBe(
      409,
    );
    await profA.put(`/api/v1/attendance/sessions/${ids.s2}/records`).send(roll('absent'));
    // Nouvel enregistrement identique : pas de seconde alerte.
    await profA.put(`/api/v1/attendance/sessions/${ids.s2}/records`).send(roll('absent'));
    const file = await dgA.get(`/api/v1/students/${ids.aminata}/attendance`);
    expect(file.body.alerts).toEqual([
      expect.objectContaining({ kind: 'absences', value: 2, threshold: 2 }),
    ]);
    const events = await fx.owner.domainEvent.findMany({
      where: { institutionId: A.id, type: 'attendance.threshold_reached' },
    });
    expect(events).toHaveLength(1);
    expect(events[0]!.payload).toMatchObject({ studentId: ids.aminata, kind: 'absences' });
  });

  it('justificatif déposé par l’étudiante, accepté : absences excusées et tracées', async () => {
    const other = await studentA
      .post('/api/v1/absence-justifications')
      .field('studentId', ids.binta)
      .field('fromDate', yesterday)
      .field('toDate', yesterday)
      .field('reason', 'Malade');
    expect(other.status).toBe(404);

    const res = await studentA
      .post('/api/v1/absence-justifications')
      .field('studentId', ids.aminata)
      .field('fromDate', yesterday)
      .field('toDate', yesterday)
      .field('reason', 'Certificat médical')
      .attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), {
        filename: 'certificat.pdf',
        contentType: 'application/pdf',
      });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'pending', hasFile: true });
    ids.justification = res.body.id;
    expect(
      (
        await studentA
          .post(`/api/v1/absence-justifications/${ids.justification}/review`)
          .send({ decision: 'approved' })
      ).status,
    ).toBe(403);
    expect(
      (
        await dgA
          .post(`/api/v1/absence-justifications/${ids.justification}/review`)
          .send({ decision: 'rejected' })
      ).status,
    ).toBe(400);

    const ok = await dgA
      .post(`/api/v1/absence-justifications/${ids.justification}/review`)
      .send({ decision: 'approved' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status: 'approved', excusedRecords: 2 });
    const again = await dgA
      .post(`/api/v1/absence-justifications/${ids.justification}/review`)
      .send({ decision: 'rejected', note: 'non' });
    expect(again.status).toBe(409);

    const file = await dgA.get(`/api/v1/students/${ids.aminata}/attendance`);
    expect(file.body.totals).toMatchObject({ absent: 0, excused: 2, unjustifiedAbsences: 0 });
    expect(
      file.body.records.every(
        (r: { justified: boolean; corrected: boolean }) => r.justified && r.corrected,
      ),
    ).toBe(true);
  });

  it('correction tracée (scolarité / direction) ; l’enseignant ne corrige pas', async () => {
    expect(
      (
        await profA
          .post(`/api/v1/attendance/records/${ids.record}/correct`)
          .send({ status: 'present', reason: 'x' })
      ).status,
    ).toBe(403);
    expect(
      (await dgA.post(`/api/v1/attendance/records/${ids.record}/correct`).send({ status: 'late' }))
        .status,
    ).toBe(400);
    const res = await dgA
      .post(`/api/v1/attendance/records/${ids.record}/correct`)
      .send({ status: 'late', lateMinutes: 10, reason: 'Arrivée constatée par la surveillance' });
    expect(res.status).toBe(200);
    const history = await dgA.get(`/api/v1/attendance/records/${ids.record}/corrections`);
    expect(history.body[0]).toMatchObject({
      oldStatus: 'excused',
      newStatus: 'late',
      newLateMinutes: 10,
      reason: 'Arrivée constatée par la surveillance',
    });
    await expect(
      fx.owner.attendanceCorrection.deleteMany({ where: { recordId: ids.record } }),
    ).rejects.toThrow();
  });

  it('après le délai, l’appel est verrouillé : seules les corrections passent', async () => {
    await fx.owner.attendanceSession.updateMany({
      where: { scheduleSessionId: ids.s1 },
      data: { locksAt: new Date(Date.now() - 1000) },
    });
    const sheet = await profA.get(`/api/v1/attendance/sessions/${ids.s1}`);
    expect(sheet.body).toMatchObject({ locked: true, canTake: false });
    const res = await profA
      .put(`/api/v1/attendance/sessions/${ids.s1}/records`)
      .send(roll('present'));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ATTENDANCE_LOCKED');
    expect(
      (await dgA.put(`/api/v1/attendance/sessions/${ids.s1}/supervision`).send(roll('present')))
        .status,
    ).toBe(409);
  });

  it('règles : délai de verrouillage réservé à la direction', async () => {
    expect(
      (
        await profA
          .put('/api/v1/attendance/settings')
          .send({ lockDelayHours: 24, qrLateAfterMinutes: 10 })
      ).status,
    ).toBe(403);
    const res = await dgA
      .put('/api/v1/attendance/settings')
      .send({ lockDelayHours: 24, qrLateAfterMinutes: 10 });
    expect(res.status).toBe(200);
    expect((await dgA.get('/api/v1/attendance/settings')).body).toEqual({
      lockDelayHours: 24,
      qrLateAfterMinutes: 10,
    });
  });
});

describe('QR dynamique', () => {
  let token = '';

  it('l’enseignant ouvre le pointage ; l’étudiante scanne et est présente', async () => {
    expect(
      (await studentA.post(`/api/v1/attendance/sessions/${ids.live}/qr`).send({})).status,
    ).toBe(403);
    const open = await profA
      .post(`/api/v1/attendance/sessions/${ids.live}/qr`)
      .send({ minutes: 10 });
    expect(open.status).toBe(201);
    token = open.body.token;
    const res = await studentA.post('/api/v1/attendance/qr/scan').send({ token });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'present', subjectName: 'Algorithmique' });
  });

  it('jeton rejoué, falsifié, expiré ou étudiant hors classe : refusé', async () => {
    const replay = await studentA.post('/api/v1/attendance/qr/scan').send({ token });
    expect(replay.status).toBe(409);
    expect(replay.body.error.code).toBe('QR_ALREADY_USED');

    const tampered = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
    expect(
      (await studentA.post('/api/v1/attendance/qr/scan').send({ token: tampered })).body.error.code,
    ).toBe('QR_INVALID');

    const row = await fx.owner.attendanceSession.findFirstOrThrow({
      where: { scheduleSessionId: ids.live },
    });
    const old = signQrToken(row.id, row.qrSecret, qrWindow(new Date()) - 3);
    const expired = await strangerA.post('/api/v1/attendance/qr/scan').send({ token: old });
    expect(expired.status).toBe(409);
    expect(expired.body.error.code).toBe('QR_EXPIRED');

    const fresh = (await profA.get(`/api/v1/attendance/sessions/${ids.live}/qr`)).body.token;
    const stranger = await strangerA.post('/api/v1/attendance/qr/scan').send({ token: fresh });
    expect(stranger.status).toBe(403);
    expect(stranger.body.error.code).toBe('NOT_IN_CLASS');
  });

  it('le pointage QR n’est pas écrasé par un « absent » de l’appel ; QR fermé', async () => {
    const res = await profA
      .put(`/api/v1/attendance/sessions/${ids.live}/records`)
      .send(roll('absent'));
    expect(res.status).toBe(200);
    const aminata = res.body.students.find(
      (s: { studentId: string }) => s.studentId === ids.aminata,
    );
    expect(aminata).toMatchObject({ status: 'present', method: 'qr' });
    await profA.delete(`/api/v1/attendance/sessions/${ids.live}/qr`);
    const closed = await profA.get(`/api/v1/attendance/sessions/${ids.live}/qr`);
    expect(closed.body.error.code).toBe('QR_CLOSED');
  });
});

describe('surveillance, statistiques, isolation', () => {
  it('interface de surveillance : séances du jour, saisie pour une autre classe', async () => {
    const day = await dgA.get(`/api/v1/attendance/day?date=${yesterday}`);
    expect(day.status).toBe(200);
    expect(day.body.map((c: { session: { id: string } }) => c.session.id).sort()).toEqual(
      [ids.s1, ids.s2].sort(),
    );
    const res = await dgA
      .put(`/api/v1/attendance/sessions/${ids.s2}/supervision`)
      .send(roll('present', 'late', {}));
    expect(res.status).toBe(400);
    const ok = await dgA.put(`/api/v1/attendance/sessions/${ids.s2}/supervision`).send({
      records: [
        { studentId: ids.aminata, status: 'present' },
        { studentId: ids.binta, status: 'late', lateMinutes: 5 },
      ],
    });
    expect(ok.status).toBe(200);
    const binta = ok.body.students.find((s: { studentId: string }) => s.studentId === ids.binta);
    expect(binta).toMatchObject({ status: 'late', method: 'supervisor' });
    expect((await profA.get(`/api/v1/attendance/day?date=${yesterday}`)).status).toBe(403);
  });

  it('statistiques par classe et par matière, export Excel', async () => {
    const res = await dgA.get('/api/v1/attendance/stats?groupBy=class');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      expect.objectContaining({ key: ids.class, label: 'GL-L1-A', sessions: 6 }),
    ]);
    const subj = await dgA.get('/api/v1/attendance/stats?groupBy=subject');
    expect(subj.body[0]).toMatchObject({ label: 'Algorithmique' });
    const xlsx = await dgA.get('/api/v1/attendance/stats/export?groupBy=student');
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
  });

  it('un autre établissement ne voit rien (404)', async () => {
    expect((await dgB.get(`/api/v1/attendance/sessions/${ids.s1}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/students/${ids.aminata}/attendance`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/absence-justifications/${ids.justification}`)).status).toBe(404);
    expect(
      (
        await dgB
          .post(`/api/v1/attendance/records/${ids.record}/correct`)
          .send({ status: 'present', reason: 'x' })
      ).status,
    ).toBe(404);
    expect((await dgB.get('/api/v1/attendance/stats')).body).toEqual([]);
  });

  it('refus : l’étudiant ne fait pas l’appel (403) et ne voit pas la feuille (404)', async () => {
    expect(
      (await studentA.put(`/api/v1/attendance/sessions/${ids.s2}/records`).send(roll('present')))
        .status,
    ).toBe(403);
    expect((await studentA.get(`/api/v1/attendance/sessions/${ids.s2}`)).status).toBe(404);
    expect((await studentA.get(`/api/v1/students/${ids.binta}/attendance`)).status).toBe(404);
  });
});
