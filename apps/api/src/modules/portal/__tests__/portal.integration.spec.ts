/**
 * Portails (module 17), sur PostgreSQL : profil du compte (étudiant, tuteur, enseignant), droits de chaque lien
 * tuteur appliqués aux notes, présences et finances (404 hors droit), coordonnées modifiables par l'étudiant (champs
 * autorisés seulement, audit), confidentialité de l'étudiant majeur, supports de cours (enseignant limité à ses
 * classes, étudiant à sa classe, formats Office reconnus), réglages, isolation des établissements et permissions.
 */
import type { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';
import { ageOn } from '../portal.service';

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
let adultA: Agent;
let minorA: Agent;
let parentA: Agent;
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
  A = await fx.institution('PorA');
  B = await fx.institution('PorB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('po-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  dgB = await signIn(
    app,
    fx,
    await fx.user('po-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  const profUser = await fx.user('po-prof', role(A, 'teacher'));
  profA = await signIn(app, fx, profUser);
  const prof2User = await fx.user('po-prof2', role(A, 'teacher'));
  prof2A = await signIn(app, fx, prof2User);
  const adultUser = await fx.user('po-adulte', role(A, 'student'));
  adultA = await signIn(app, fx, adultUser);
  const minorUser = await fx.user('po-mineur', role(A, 'student'));
  minorA = await signIn(app, fx, minorUser);
  const parentUser = await fx.user('po-parent', role(A, 'guardian'));
  parentA = await signIn(app, fx, parentUser);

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
      .send({ code: 'L1', name: 'L1', rank: 1 })
  ).body.id;
  for (const key of ['class', 'class2']) {
    ids[key] = (
      await dgA.post('/api/v1/classes').send({
        academicYearId: ids.year,
        programId: ids.program,
        levelId: ids.level,
        code: key.toUpperCase(),
        name: key === 'class' ? 'LSIO 1 A' : 'LSIO 1 B',
        capacity: 100,
      })
    ).body.id;
  }
  ids.subject = (
    await dgA
      .post('/api/v1/subjects')
      .send({ code: 'ANA1', name: 'Anatomie', courseTypes: ['lecture'] })
  ).body.id;
  ids.subject2 = (
    await dgA
      .post('/api/v1/subjects')
      .send({ code: 'PHY1', name: 'Physiologie', courseTypes: ['lecture'] })
  ).body.id;
  for (const [key, userId, classId, subjectId, last] of [
    ['teacher', profUser.id, ids.class, ids.subject, 'Sy'],
    ['teacher2', prof2User.id, ids.class2, ids.subject2, 'Ba'],
  ] as const) {
    ids[key] = (
      await dgA.post('/api/v1/teachers').send({ userId, firstName: 'Prof', lastName: last })
    ).body.id;
    const assignment = await dgA.post('/api/v1/teaching-assignments').send({
      teacherId: ids[key],
      classId,
      subjectId,
      courseType: 'lecture',
      plannedHours: 30,
    });
    expect(assignment.status).toBe(201);
  }

  for (const [key, userId, classId, birthDate, first] of [
    ['adult', adultUser.id, ids.class, '2000-03-15', 'Awa'],
    ['minor', minorUser.id, ids.class2, day(-16 * 366), 'Fatou'],
  ] as const) {
    const s = await dgA.post('/api/v1/students').send({
      student: { lastName: 'Diop', firstName: first, sex: 'F', birthDate, phone: '77 000 00 00' },
      enrollment: {
        academicYearId: ids.year,
        programId: ids.program,
        levelId: ids.level,
        classId,
      },
      confirmDuplicate: true,
    });
    expect(s.status).toBe(201);
    ids[key] = s.body.id;
    await fx.owner.student.update({ where: { id: s.body.id }, data: { userId } });
  }

  // Le parent suit les deux enfants : tout pour la mineure, présences seulement pour l'aînée.
  const guardianEmail = fx.email('po-parent-dossier');
  const first = await dgA.post(`/api/v1/students/${ids.minor}/guardians`).send({
    guardian: { firstName: 'Moussa', lastName: 'Diop', email: guardianEmail },
    relationship: 'father',
  });
  expect(first.status).toBe(201);
  const guardian = await fx.owner.guardian.findFirstOrThrow({ where: { email: guardianEmail } });
  await fx.owner.guardian.update({ where: { id: guardian.id }, data: { userId: parentUser.id } });
  const second = await dgA.post(`/api/v1/students/${ids.adult}/guardians`).send({
    guardianId: guardian.id,
    relationship: 'father',
    canViewResults: false,
    canViewFinance: false,
    canViewAttendance: true,
  });
  expect(second.status).toBe(201);
  const links = await fx.owner.studentGuardian.findMany({ where: { guardianId: guardian.id } });
  ids.linkAdult = links.find((l) => l.studentId === ids.adult)!.id;
  ids.linkMinor = links.find((l) => l.studentId === ids.minor)!.id;
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('profil du compte', () => {
  it('étudiant, parent (droits par enfant), enseignant, direction', async () => {
    const student = (await adultA.get('/api/v1/portal/me')).body;
    expect(student.portals).toEqual(['student']);
    expect(student.staff).toBe(false);
    expect(student.student).toMatchObject({
      id: ids.adult,
      firstName: 'Awa',
      enrollment: { className: 'LSIO 1 A', programName: 'Sciences infirmières', levelName: 'L1' },
    });

    const parent = (await parentA.get('/api/v1/portal/me')).body;
    expect(parent.portals).toEqual(['guardian']);
    expect(parent.student).toBeNull();
    const byId = Object.fromEntries(
      (parent.children as { id: string; rights: object }[]).map((c) => [c.id, c.rights]),
    );
    expect(byId[ids.minor!]).toEqual({ results: true, attendance: true, finance: true });
    expect(byId[ids.adult!]).toEqual({ results: false, attendance: true, finance: false });

    const prof = (await profA.get('/api/v1/portal/me')).body;
    expect(prof.portals).toEqual(['teacher']);
    expect(prof.teacher).toMatchObject({ id: ids.teacher });

    const dg = (await dgA.get('/api/v1/portal/me')).body;
    expect(dg).toMatchObject({ portals: [], staff: true });
  });
});

describe('droits des liens tuteurs (module 07)', () => {
  it('sans droit « résultats » ni « finances » : 404 sur les notes, résultats et finances de cet enfant', async () => {
    for (const path of ['grades', 'results', 'finances']) {
      expect((await parentA.get(`/api/v1/students/${ids.adult}/${path}`)).status).toBe(404);
      expect((await parentA.get(`/api/v1/students/${ids.minor}/${path}`)).status).toBe(200);
    }
    expect((await parentA.get(`/api/v1/students/${ids.adult}/attendance`)).status).toBe(200);
    // Les listes ne montrent que les enfants autorisés pour le sujet.
    const invoices = await parentA.get('/api/v1/invoices');
    expect(invoices.status).toBe(200);
    expect(
      (invoices.body.data as { studentId: string }[]).every((i) => i.studentId !== ids.adult),
    ).toBe(true);
  });

  it('un étudiant ne voit pas le dossier d’un autre (404)', async () => {
    expect((await adultA.get(`/api/v1/students/${ids.minor}`)).status).toBe(404);
    expect((await adultA.get(`/api/v1/students/${ids.minor}/grades`)).status).toBe(404);
    expect((await adultA.get(`/api/v1/students/${ids.adult}/grades`)).status).toBe(200);
  });
});

describe('coordonnées de l’étudiant (PRD §8 règle 13)', () => {
  it('modifie ses champs autorisés, refuse les autres, trace la modification', async () => {
    const res = await adultA
      .patch('/api/v1/portal/profile')
      .send({ phone: '78 111 22 33', address: 'Médina, Dakar', emergencyContactName: 'Moussa' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      studentId: ids.adult,
      phone: '78 111 22 33',
      address: 'Médina, Dakar',
      emergencyContactName: 'Moussa',
    });
    const refused = await adultA.patch('/api/v1/portal/profile').send({ lastName: 'Autre' });
    expect(refused.status).toBe(400);
    const row = await fx.owner.student.findUniqueOrThrow({ where: { id: ids.adult } });
    expect(row.lastName).toBe('Diop');
    const audit = await fx.owner.auditLog.findFirst({
      where: { institutionId: A.id, action: 'students.student.self_updated', entityId: ids.adult },
    });
    expect(audit?.before).toMatchObject({ phone: '77 000 00 00' });
  });

  it('réservé à l’étudiant : parent et enseignant reçoivent un refus', async () => {
    expect((await parentA.patch('/api/v1/portal/profile').send({ phone: '1' })).status).toBe(403);
    expect((await profA.get('/api/v1/portal/profile')).status).toBe(403);
  });
});

describe('confidentialité de l’étudiant majeur', () => {
  it('l’étudiant majeur restreint l’accès de son tuteur ; le parent perd l’accès aussitôt', async () => {
    const profile = (await adultA.get('/api/v1/portal/profile')).body;
    expect(profile.canRestrictGuardians).toBe(true);
    expect(profile.guardians).toHaveLength(1);
    const res = await adultA
      .patch(`/api/v1/portal/profile/guardians/${ids.linkAdult}`)
      .send({ attendance: false });
    expect(res.status).toBe(200);
    expect(res.body.guardians[0].rights).toEqual({
      results: false,
      attendance: false,
      finance: false,
    });
    expect((await parentA.get(`/api/v1/students/${ids.adult}/attendance`)).status).toBe(404);
    // Il peut rouvrir l'accès.
    await adultA
      .patch(`/api/v1/portal/profile/guardians/${ids.linkAdult}`)
      .send({ attendance: true });
    expect((await parentA.get(`/api/v1/students/${ids.adult}/attendance`)).status).toBe(200);
  });

  it('mineur, lien d’un autre étudiant, réglage fermé : refusés', async () => {
    const minor = await minorA
      .patch(`/api/v1/portal/profile/guardians/${ids.linkMinor}`)
      .send({ results: false });
    expect(minor.status).toBe(403);
    expect(minor.body.error.code).toBe('PRIVACY_NOT_ALLOWED');
    expect((await minorA.get('/api/v1/portal/profile')).body.canRestrictGuardians).toBe(false);
    expect(
      (
        await adultA
          .patch(`/api/v1/portal/profile/guardians/${ids.linkMinor}`)
          .send({ results: false })
      ).status,
    ).toBe(404);

    expect(
      (await profA.put('/api/v1/portal/settings').send({ adultPrivacy: false, majorityAge: 18 }))
        .status,
    ).toBe(403);
    const closed = await dgA
      .put('/api/v1/portal/settings')
      .send({ adultPrivacy: false, majorityAge: 18 });
    expect(closed.body).toEqual({ adultPrivacy: false, majorityAge: 18 });
    expect(
      (
        await adultA
          .patch(`/api/v1/portal/profile/guardians/${ids.linkAdult}`)
          .send({ results: true })
      ).status,
    ).toBe(403);
    await dgA.put('/api/v1/portal/settings').send({ adultPrivacy: true, majorityAge: 18 });
    // Réglages d'un autre établissement inchangés.
    expect((await dgB.get('/api/v1/portal/settings')).body).toEqual({
      adultPrivacy: true,
      majorityAge: 18,
    });
  });

  it('calcul de l’âge révolu', () => {
    expect(ageOn('2008-12-12', '2026-12-12')).toBe(18);
    expect(ageOn('2008-12-13', '2026-12-12')).toBe(17);
    expect(ageOn('2008-02-29', '2026-03-01')).toBe(18);
  });
});

describe('supports de cours', () => {
  it('l’enseignant publie pour sa classe et sa matière seulement', async () => {
    const res = await profA
      .post('/api/v1/course-materials')
      .field('classId', ids.class!)
      .field('subjectId', ids.subject!)
      .field('title', 'Chapitre 1 : le squelette')
      .attach('file', PDF, 'chapitre-1.pdf');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      className: 'LSIO 1 A',
      subjectName: 'Anatomie',
      fileName: 'chapitre-1.pdf',
      mimeType: 'application/pdf',
      canDelete: true,
    });
    ids.material = res.body.id;

    const otherClass = await profA
      .post('/api/v1/course-materials')
      .field('classId', ids.class2!)
      .field('title', 'Hors affectation')
      .attach('file', PDF, 'x.pdf');
    expect(otherClass.status).toBe(403);
    const otherSubject = await profA
      .post('/api/v1/course-materials')
      .field('classId', ids.class!)
      .field('subjectId', ids.subject2!)
      .field('title', 'Autre matière')
      .attach('file', PDF, 'x.pdf');
    expect(otherSubject.status).toBe(403);
    const badType = await profA
      .post('/api/v1/course-materials')
      .field('classId', ids.class!)
      .field('title', 'Script')
      .attach('file', Buffer.from('#!/bin/sh\necho hi\n'), 'script.sh');
    expect(badType.status).toBe(415);
    expect((await adultA.post('/api/v1/course-materials').field('title', 'x')).status).toBe(403);
  });

  it('formats Office reconnus (classeur Excel)', async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('Exercices').addRow(['Question', 'Réponse']);
    const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
    const res = await profA
      .post('/api/v1/course-materials')
      .field('classId', ids.class!)
      .field('title', 'Exercices')
      .attach('file', xlsx, 'exercices.xlsx');
    expect(res.status).toBe(201);
    expect(res.body.mimeType).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    ids.material2 = res.body.id;
  });

  it('visibilité : étudiant de la classe, pas celui d’une autre ; enseignant de ses classes', async () => {
    const list = await adultA.get('/api/v1/course-materials');
    expect(list.status).toBe(200);
    expect((list.body.data as { id: string }[]).map((m) => m.id).sort()).toEqual(
      [ids.material, ids.material2].sort(),
    );
    expect(list.body.data[0].canDelete).toBe(false);
    const file = await adultA.get(`/api/v1/course-materials/${ids.material}/file`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    expect(file.headers['content-disposition']).toContain('chapitre-1.pdf');

    expect((await minorA.get('/api/v1/course-materials')).body.meta.total).toBe(0);
    expect((await minorA.get(`/api/v1/course-materials/${ids.material}/file`)).status).toBe(404);
    expect((await prof2A.get('/api/v1/course-materials')).body.meta.total).toBe(0);
    expect((await prof2A.get(`/api/v1/course-materials/${ids.material}`)).status).toBe(404);
    // Le parent n'a pas accès aux supports de cours.
    expect((await parentA.get('/api/v1/course-materials')).status).toBe(403);
    // La direction voit tout, avec filtre par classe.
    const dg = await dgA.get('/api/v1/course-materials').query({ classId: ids.class });
    expect(dg.body.meta.total).toBe(2);
  });

  it('retrait : l’auteur ou la direction ; jamais supprimé en base', async () => {
    expect((await prof2A.delete(`/api/v1/course-materials/${ids.material}`)).status).toBe(404);
    expect((await profA.delete(`/api/v1/course-materials/${ids.material}`)).status).toBe(204);
    expect((await dgA.delete(`/api/v1/course-materials/${ids.material2}`)).status).toBe(204);
    expect((await adultA.get('/api/v1/course-materials')).body.meta.total).toBe(0);
    const row = await fx.owner.courseMaterial.findUniqueOrThrow({ where: { id: ids.material! } });
    expect(row.deletedAt).not.toBeNull();
    const audit = await fx.owner.auditLog.count({
      where: { institutionId: A.id, action: 'academics.material.removed' },
    });
    expect(audit).toBe(2);
  });
});

describe('exercices à rendre (D-107)', () => {
  const publish = (title: string, dueAt: string | null) => {
    const req = profA
      .post('/api/v1/course-materials')
      .field('classId', ids.class!)
      .field('subjectId', ids.subject!)
      .field('title', title)
      .field('kind', 'exercise');
    if (dueAt) req.field('dueAt', dueAt);
    return req.attach('file', PDF, 'sujet.pdf');
  };
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

  it('l’enseignant publie un exercice ; les étudiants de la classe sont prévenus', async () => {
    const res = await publish('Exercice 1 : os du crâne', inDays(7));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ kind: 'exercise', submissions: { submitted: 0 } });
    expect(res.body.dueAt).toBeTruthy();
    ids.exercise = res.body.id;
    const event = await fx.owner.domainEvent.findFirst({
      where: { institutionId: A.id, type: 'academics.material_published' },
      orderBy: { occurredAt: 'desc' },
    });
    expect(event?.payload).toMatchObject({ materialId: ids.exercise, kind: 'exercise' });

    const support = await profA
      .post('/api/v1/course-materials')
      .field('classId', ids.class!)
      .field('subjectId', ids.subject!)
      .field('title', 'Support daté')
      .field('dueAt', inDays(3))
      .attach('file', PDF, 'support.pdf');
    expect(support.status).toBe(400);
  });

  it('l’étudiant de la classe rend, remplace, puis ne remplace plus un rendu commenté', async () => {
    const before = await adultA.get(`/api/v1/course-materials/${ids.exercise}`);
    expect(before.body).toMatchObject({ mySubmission: null, submissions: null });

    const sent = await adultA
      .post(`/api/v1/course-materials/${ids.exercise}/submission`)
      .field('comment', 'Voici mon travail')
      .attach('file', PDF, 'rendu.pdf');
    expect(sent.status).toBe(200);
    expect(sent.body).toMatchObject({ late: false, fileName: 'rendu.pdf' });
    const replaced = await adultA
      .post(`/api/v1/course-materials/${ids.exercise}/submission`)
      .attach('file', PDF, 'rendu-v2.pdf');
    expect(replaced.status).toBe(200);
    expect(replaced.body.id).toBe(sent.body.id);
    const mine = await adultA.get(`/api/v1/course-materials/${ids.exercise}`);
    expect(mine.body.mySubmission.fileName).toBe('rendu-v2.pdf');

    // Autre classe : l'exercice n'est pas visible. Parent : pas de droit sur les supports.
    expect(
      (
        await minorA
          .post(`/api/v1/course-materials/${ids.exercise}/submission`)
          .attach('file', PDF, 'x.pdf')
      ).status,
    ).toBe(404);
    expect(
      (
        await parentA
          .post(`/api/v1/course-materials/${ids.exercise}/submission`)
          .attach('file', PDF, 'x.pdf')
      ).status,
    ).toBe(403);

    // L'enseignant voit toute la classe, télécharge et commente.
    const list = await profA.get(`/api/v1/course-materials/${ids.exercise}/submissions`);
    expect(list.status).toBe(200);
    const row = list.body.rows.find((r: { studentId: string }) => r.studentId === ids.adult);
    expect(row.submission.fileName).toBe('rendu-v2.pdf');
    expect(list.body.material.submissions.submitted).toBe(1);
    const fileUrl = `/api/v1/course-materials/${ids.exercise}/submissions/${row.submission.id}/file`;
    expect((await profA.get(fileUrl)).status).toBe(200);
    expect((await adultA.get(fileUrl)).status).toBe(200);
    expect((await minorA.get(fileUrl)).status).toBe(404);
    expect((await prof2A.get(`/api/v1/course-materials/${ids.exercise}/submissions`)).status).toBe(
      404,
    );
    expect((await adultA.get(`/api/v1/course-materials/${ids.exercise}/submissions`)).status).toBe(
      403,
    );

    const feedback = await profA
      .post(`/api/v1/course-materials/${ids.exercise}/submissions/${row.submission.id}/feedback`)
      .send({ feedback: 'Bon travail, revoir le sphénoïde.' });
    expect(feedback.status).toBe(200);
    expect(feedback.body.reviewerName).toBeTruthy();
    const locked = await adultA
      .post(`/api/v1/course-materials/${ids.exercise}/submission`)
      .attach('file', PDF, 'rendu-v3.pdf');
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('ALREADY_REVIEWED');
  });

  it('après la date limite : premier rendu marqué en retard, plus de remplacement', async () => {
    const res = await publish('Exercice 2 : déjà échu', inDays(-1));
    expect(res.status).toBe(201);
    const late = await adultA
      .post(`/api/v1/course-materials/${res.body.id}/submission`)
      .attach('file', PDF, 'tard.pdf');
    expect(late.status).toBe(200);
    expect(late.body.late).toBe(true);
    const again = await adultA
      .post(`/api/v1/course-materials/${res.body.id}/submission`)
      .attach('file', PDF, 'tard-2.pdf');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('DEADLINE_PASSED');
    // Un support de cours n'attend pas de rendu.
    const support = await adultA
      .get('/api/v1/course-materials')
      .then((r) => r.body.data.find((m: { kind: string }) => m.kind === 'material'));
    if (support) {
      const refused = await adultA
        .post(`/api/v1/course-materials/${support.id}/submission`)
        .attach('file', PDF, 'x.pdf');
      expect(refused.status).toBe(409);
    }
  });

  it('un autre établissement ne voit pas les rendus', async () => {
    expect((await dgB.get(`/api/v1/course-materials/${ids.exercise}/submissions`)).status).toBe(
      404,
    );
  });
});

describe('isolation des établissements', () => {
  it('un établissement ne voit ni les supports ni les dossiers de l’autre (404)', async () => {
    const res = await profA
      .post('/api/v1/course-materials')
      .field('classId', ids.class!)
      .field('title', 'Chapitre 2')
      .attach('file', PDF, 'chapitre-2.pdf');
    expect(res.status).toBe(201);
    expect((await dgB.get(`/api/v1/course-materials/${res.body.id}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/course-materials/${res.body.id}/file`)).status).toBe(404);
    expect((await dgB.delete(`/api/v1/course-materials/${res.body.id}`)).status).toBe(404);
    expect((await dgB.get('/api/v1/course-materials')).body.meta.total).toBe(0);
    const foreignClass = await dgB
      .post('/api/v1/course-materials')
      .field('classId', ids.class!)
      .field('title', 'Intrusion')
      .attach('file', PDF, 'x.pdf');
    expect(foreignClass.status).toBe(400);
    expect((await dgB.get(`/api/v1/students/${ids.adult}`)).status).toBe(404);
  });
});
