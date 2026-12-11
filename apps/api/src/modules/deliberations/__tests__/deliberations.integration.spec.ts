/**
 * Délibérations (module 13), sur PostgreSQL : étapes, contrôle des notes, calcul par le moteur avec la règle
 * « examen d'UE » (EF par matière 40 %, ES par UE 60 %), décisions proposées, jury et motif, validation qui
 * verrouille (API et déclencheur), relevé conforme aux notes, publication, espace étudiant, réouverture,
 * isolation entre établissements et refus par permission.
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
let B: Inst;
let dgA: Agent;
let deA: Agent;
let profA: Agent;
let studentA: Agent;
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
const binary = (
  res: { on: (e: string, cb: (c?: Buffer) => void) => void; setEncoding?: unknown },
  cb: (err: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (c?: Buffer) => chunks.push(c!));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

/** Évaluation validée : création, ouverture, saisie, clôture, validation par la direction. */
async function graded(
  target: { subjectId?: string; teachingUnitId?: string },
  component: string,
  marks: Record<string, string>,
) {
  const created = await profA.post('/api/v1/assessments').send({
    classId: ids.class,
    type: component === 'ef' ? 'continuous' : 'exam',
    gradeScaleId: ids.scale,
    coefficient: '1',
    title: component.toUpperCase(),
    component,
    ...target,
  });
  expect(created.status).toBe(201);
  const id = created.body.id as string;
  await profA.post(`/api/v1/assessments/${id}/open`);
  const saved = await profA.put(`/api/v1/assessments/${id}/grades`).send({
    entries: Object.entries(marks).map(([studentId, value]) => ({
      studentId,
      state: 'graded',
      value,
    })),
  });
  expect(saved.status).toBe(200);
  await profA.post(`/api/v1/assessments/${id}/close`);
  return id;
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('DelibA');
  B = await fx.institution('DelibB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('dl-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  deA = await signIn(
    app,
    fx,
    await fx.user('dl-dea', { ...role(A, 'academic_director'), mfa: true }),
  );
  dgB = await signIn(
    app,
    fx,
    await fx.user('dl-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  const profUser = await fx.user('dl-prof', role(A, 'teacher'));
  profA = await signIn(app, fx, profUser);
  const studentUser = await fx.user('dl-etu', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);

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
  for (const [key, code, credits] of [
    ['u1', 'SIO111', 4],
    ['u2', 'SIO112', 2],
  ] as const) {
    ids[key] = (
      await dgA.post(`/api/v1/curricula/${cur.body.id}/units`).send({
        levelId: ids.level,
        periodIndex: 1,
        code,
        name: `UE ${code}`,
        credits,
      })
    ).body.id;
  }
  for (const [key, code, unit] of [
    ['m1', 'SIO1111', 'u1'],
    ['m2', 'SIO1112', 'u1'],
    ['m3', 'SIO1121', 'u2'],
  ] as const) {
    ids[key] = (
      await dgA
        .post('/api/v1/subjects')
        .send({ code, name: `Matière ${code}`, courseTypes: ['lecture'] })
    ).body.id;
    await dgA.post(`/api/v1/teaching-units/${ids[unit]}/subjects`).send({ subjectId: ids[key] });
  }
  ids.prof = (
    await dgA
      .post('/api/v1/teachers')
      .send({ userId: profUser.id, firstName: 'Papa', lastName: 'Ndiaye' })
  ).body.id;
  for (const subject of ['m1', 'm2', 'm3']) {
    await dgA.post('/api/v1/teaching-assignments').send({
      teacherId: ids.prof,
      classId: ids.class,
      subjectId: ids[subject],
      courseType: 'lecture',
      plannedHours: 20,
    });
  }
  for (const unit of ['u1', 'u2']) {
    const set = await dgA
      .put('/api/v1/unit-responsibles')
      .send({ classId: ids.class, teachingUnitId: ids[unit], teacherId: ids.prof });
    expect(set.status).toBe(200);
  }
  for (const [key, last, first, sex] of [
    ['s1', 'Diallo', 'Khadidiatou', 'F'],
    ['s2', 'Sarr', 'Moussa', 'M'],
  ] as const) {
    const s = await dgA.post('/api/v1/students').send({
      student: {
        lastName: last,
        firstName: first,
        sex,
        birthDate: '2003-12-04',
        birthPlace: 'Dakar',
      },
      enrollment: {
        academicYearId: ids.year,
        programId: ids.program,
        levelId: ids.level,
        classId: ids.class,
      },
    });
    expect(s.status).toBe(201);
    ids[key] = s.body.id;
  }
  await fx.owner.student.update({ where: { id: ids.s1 }, data: { userId: studentUser.id } });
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
  await fx.close();
});

describe('création et contrôle des notes', () => {
  it('création par la direction, refusée à l’enseignant ; doublon refusé', async () => {
    const body = { classId: ids.class, kind: 'period', periodIndex: 1, session: 'normal' };
    expect((await profA.post('/api/v1/deliberations').send(body)).status).toBe(403);
    const created = await deA.post('/api/v1/deliberations').send(body);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      status: 'entry',
      periodLabel: expect.any(String),
      check: expect.objectContaining({ students: 2, missingRule: false, missingCurriculum: false }),
    });
    ids.d = created.body.id;
    const dup = await deA.post('/api/v1/deliberations').send(body);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DELIBERATION_EXISTS');
    // L'enseignant de la classe la consulte, pas une autre direction.
    expect((await profA.get(`/api/v1/deliberations/${ids.d}`)).status).toBe(200);
    expect((await dgB.get(`/api/v1/deliberations/${ids.d}`)).status).toBe(404);
  });

  it('la saisie ne se clôt pas tant qu’une évaluation n’est pas validée', async () => {
    expect((await deA.post(`/api/v1/deliberations/${ids.d}/advance`)).body.status).toBe(
      'verification',
    );
    // EF par matière ; ES par UE. Étudiante 1 : réussite ; étudiant 2 : échec.
    const efs = [
      await graded({ subjectId: ids.m1 }, 'ef', { [ids.s1!]: '14', [ids.s2!]: '6' }),
      await graded({ subjectId: ids.m2 }, 'ef', { [ids.s1!]: '12', [ids.s2!]: '6' }),
      await graded({ subjectId: ids.m3 }, 'ef', { [ids.s1!]: '15', [ids.s2!]: '8' }),
      await graded({ teachingUnitId: ids.u1 }, 'es', { [ids.s1!]: '13', [ids.s2!]: '5' }),
      await graded({ teachingUnitId: ids.u2 }, 'es', { [ids.s1!]: '11', [ids.s2!]: '6' }),
    ];
    const blocked = await deA.post(`/api/v1/deliberations/${ids.d}/advance`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('GRADES_NOT_READY');
    expect(blocked.body.error.details.pendingAssessments).toHaveLength(5);
    for (const id of efs) {
      expect((await deA.post(`/api/v1/assessments/${id}/validate`)).status).toBe(200);
    }
    const closed = await deA.post(`/api/v1/deliberations/${ids.d}/advance`);
    expect(closed.status).toBe(200);
    expect(closed.body.status).toBe('entry_closed');
  });
});

describe('calcul et jury', () => {
  it('moyennes par le moteur (EF 40 %, ES 60 %), décisions proposées, rangs', async () => {
    const computed = await deA.post(`/api/v1/deliberations/${ids.d}/advance`);
    expect(computed.status).toBe(200);
    expect(computed.body.status).toBe('computed');
    const sheet = await deA.get(`/api/v1/deliberations/${ids.d}/sheet`);
    expect(sheet.status).toBe(200);
    expect(sheet.body.units.map((u: { code: string }) => u.code)).toEqual(['SIO111', 'SIO112']);
    const r1 = sheet.body.results.find((r: { studentId: string }) => r.studentId === ids.s1);
    const r2 = sheet.body.results.find((r: { studentId: string }) => r.studentId === ids.s2);
    // UE1 : EF (14+12)/2 = 13 × 40 % + ES 13 × 60 % = 13 ; UE2 : 15 × 40 % + 11 × 60 % = 12,6.
    expect(r1.units[ids.u1!]).toMatchObject({ average: 13, status: 'validated' });
    expect(r1.units[ids.u2!]).toMatchObject({ average: 12.6, status: 'validated' });
    expect(r1).toMatchObject({
      rank: 1,
      creditsEarned: 6,
      credits: 6,
      proposedDecision: 'admitted',
      decision: 'admitted',
      proposedMention: 'Assez bien',
    });
    expect(r1.average).toBeCloseTo((13 * 4 + 12.6 * 2) / 6, 1);
    // UE1 : 6 × 40 % + 5 × 60 % = 5,4 ; UE2 : 8 × 40 % + 6 × 60 % = 6,8 → rattrapage proposé.
    expect(r2.units[ids.u1!].average).toBe(5.4);
    expect(r2).toMatchObject({
      rank: 2,
      creditsEarned: 0,
      proposedDecision: 'retake',
      mention: null,
    });
    ids.r1 = r1.id;
    ids.r2 = r2.id;
  });

  it('jury requis avant la préparation ; motif obligatoire pour s’écarter de la proposition', async () => {
    const noJury = await deA.post(`/api/v1/deliberations/${ids.d}/advance`);
    expect(noJury.body.error.code).toBe('JURY_INCOMPLETE');
    const jury = await deA.put(`/api/v1/deliberations/${ids.d}/jury`).send({
      meetingAt: new Date().toISOString(),
      location: 'Salle du conseil',
      members: [
        { name: 'Pr Aminata Ba', role: 'president' },
        { name: 'Papa Ndiaye', role: 'member', teacherId: ids.prof },
      ],
    });
    expect(jury.status).toBe(200);
    expect(jury.body.jury).toHaveLength(2);
    // Décision avant la réunion : refusée.
    expect(
      (await deA.patch(`/api/v1/deliberation-results/${ids.r2}`).send({ decision: 'adjourned' }))
        .status,
    ).toBe(409);
    expect((await deA.post(`/api/v1/deliberations/${ids.d}/advance`)).body.status).toBe('prepared');
    expect((await deA.post(`/api/v1/deliberations/${ids.d}/advance`)).body.status).toBe('jury');

    const noReason = await deA
      .patch(`/api/v1/deliberation-results/${ids.r2}`)
      .send({ decision: 'adjourned' });
    expect(noReason.status).toBe(400);
    expect(noReason.body.error.code).toBe('REASON_REQUIRED');
    const decided = await deA.patch(`/api/v1/deliberation-results/${ids.r2}`).send({
      decision: 'adjourned',
      reason: 'Absences répétées au rattrapage précédent',
      appreciation: 'Avertissement',
    });
    expect(decided.status).toBe(200);
    expect(decided.body).toMatchObject({
      decision: 'adjourned',
      proposedDecision: 'retake',
      juryNote: 'Absences répétées au rattrapage précédent',
      appreciation: 'Avertissement',
    });
    // Points de jury : moyenne après jury, mention recalculée.
    const points = await deA.patch(`/api/v1/deliberation-results/${ids.r1}`).send({
      decision: 'admitted',
      juryPoints: 1.5,
      reason: 'Engagement en stage',
      appreciation: 'Encouragements',
    });
    expect(points.status).toBe(200);
    expect(points.body.finalAverage).toBeCloseTo(points.body.average + 1.5, 2);
    expect(points.body.mention).toBe('Bien');
    const changes = await deA.get(`/api/v1/deliberation-results/${ids.r2}/changes`);
    expect(changes.body).toEqual([
      expect.objectContaining({ beforeDecision: 'retake', afterDecision: 'adjourned' }),
    ]);
    expect((await deA.post(`/api/v1/deliberations/${ids.d}/advance`)).body.status).toBe('decided');
  });
});

describe('validation, verrouillage, documents, publication', () => {
  it('validation officielle : résultats verrouillés (API et base)', async () => {
    const again = await deA.post(`/api/v1/deliberations/${ids.d}/advance`);
    expect(again.status).toBe(409);
    expect((await profA.post(`/api/v1/deliberations/${ids.d}/validate`)).status).toBe(403);
    const validated = await deA.post(`/api/v1/deliberations/${ids.d}/validate`);
    expect(validated.status).toBe(200);
    expect(validated.body).toMatchObject({
      status: 'validated',
      can: expect.objectContaining({ publish: true }),
    });
    const sheet = await deA.get(`/api/v1/deliberations/${ids.d}/sheet`);
    expect(sheet.body.results.every((r: { locked: boolean }) => r.locked)).toBe(true);
    expect(
      (
        await deA
          .patch(`/api/v1/deliberation-results/${ids.r2}`)
          .send({ decision: 'admitted', reason: 'x' })
      ).status,
    ).toBe(409);
    // Même le propriétaire de la base ne modifie pas un résultat verrouillé.
    await expect(
      fx.owner.deliberationResult.update({ where: { id: ids.r2 }, data: { decision: 'admitted' } }),
    ).rejects.toThrow();
    await expect(fx.owner.deliberationResult.delete({ where: { id: ids.r2 } })).rejects.toThrow();
    expect((await deA.post(`/api/v1/deliberations/${ids.d}/back`)).status).toBe(409);
  });

  it('relevé émis (numéro, PDF), conforme aux notes ; l’étudiant attend la publication', async () => {
    // Non publié : l'étudiante ne télécharge pas son relevé.
    expect(
      (await studentA.get(`/api/v1/deliberation-results/${ids.r1}/documents/bulletin/file`)).status,
    ).toBe(404);
    const issued = await deA.post(`/api/v1/deliberation-results/${ids.r1}/documents/bulletin`);
    expect(issued.status).toBe(200);
    expect(issued.body).toMatchObject({ templateKey: 'deliberations.transcript_components' });
    // Même document à la seconde demande.
    const twice = await deA.post(`/api/v1/deliberation-results/${ids.r1}/documents/bulletin`);
    expect(twice.body.id).toBe(issued.body.id);
    const doc = await fx.owner.generatedDocument.findUniqueOrThrow({
      where: { id: issued.body.id },
    });
    const data = doc.data as {
      units: {
        code: string;
        average: string;
        subjectMark: string;
        unitMark: string;
        subjects: { mark: string }[];
      }[];
      result: { decisionLabel: string; mention: string; finalAverage: string };
      student: { civility: string };
    };
    expect(data.student.civility).toBe('Madame');
    expect(data.units[0]).toMatchObject({
      code: 'SIO111',
      average: '13,00',
      subjectMark: '13,00',
      unitMark: '13,00',
    });
    expect(data.units[0]!.subjects.map((s) => s.mark)).toEqual(['14,00', '12,00']);
    expect(data.units[1]).toMatchObject({ code: 'SIO112', average: '12,60' });
    expect(data.result).toMatchObject({ decisionLabel: 'Admise', mention: 'Bien' });

    const file = await deA
      .get(`/api/v1/deliberation-results/${ids.r1}/documents/bulletin/file`)
      .buffer(true)
      .parse(binary as never);
    expect(file.status).toBe(200);
    expect((file.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    // Attestation : réservée à la délibération annuelle.
    const att = await deA.post(`/api/v1/deliberation-results/${ids.r1}/documents/attestation`);
    expect(att.status).toBe(409);
    expect(att.body.error.code).toBe('NOT_ADMITTED');
  });

  it('relevés de la classe en un PDF, procès-verbal et listes', async () => {
    const batch = await deA
      .post(`/api/v1/deliberations/${ids.d}/bulletins`)
      .buffer(true)
      .parse(binary as never);
    expect(batch.status).toBe(200);
    expect(batch.headers['x-documents-count']).toBe('2');
    expect((batch.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    const pv = await deA.post(`/api/v1/deliberations/${ids.d}/minutes`);
    expect(pv.status).toBe(200);
    expect(pv.body).toMatchObject({ templateKey: 'deliberations.minutes' });
    const admitted = await deA.get(`/api/v1/deliberations/${ids.d}/lists/admitted`);
    expect(admitted.status).toBe(200);
    expect(admitted.headers['content-type']).toContain('application/pdf');
    expect((await profA.post(`/api/v1/deliberations/${ids.d}/minutes`)).status).toBe(403);
  });

  it('publication : l’étudiante voit son résultat et télécharge son relevé ; autre établissement 404', async () => {
    expect((await profA.post(`/api/v1/deliberations/${ids.d}/publish`)).status).toBe(403);
    const published = await deA.post(`/api/v1/deliberations/${ids.d}/publish`);
    expect(published.body.status).toBe('published');
    const mine = await studentA.get(`/api/v1/students/${ids.s1}/results`);
    expect(mine.status).toBe(200);
    expect(mine.body).toEqual([
      expect.objectContaining({
        decision: 'admitted',
        mention: 'Bien',
        rank: 1,
        headcount: 2,
        canDownloadBulletin: true,
      }),
    ]);
    expect((await studentA.get(`/api/v1/students/${ids.s2}/results`)).status).toBe(404);
    const file = await studentA.get(
      `/api/v1/deliberation-results/${ids.r1}/documents/bulletin/file`,
    );
    expect(file.status).toBe(200);
    expect(
      (await studentA.get(`/api/v1/deliberation-results/${ids.r2}/documents/bulletin/file`)).status,
    ).toBe(404);
    expect((await dgB.get(`/api/v1/deliberations/${ids.d}/sheet`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/students/${ids.s1}/results`)).status).toBe(404);
    expect(
      (await dgB.get(`/api/v1/deliberation-results/${ids.r1}/documents/bulletin/file`)).status,
    ).toBe(404);
    expect(
      (await dgB.post(`/api/v1/deliberations/${ids.d}/reopen`).send({ reason: 'x' })).status,
    ).toBe(404);
    expect((await dgB.get('/api/v1/deliberations')).body.data).toHaveLength(0);
  });

  it('réouverture exceptionnelle : motif, retour au jury, documents révoqués, résultats modifiables', async () => {
    expect(
      (await deA.post(`/api/v1/deliberations/${ids.d}/reopen`).send({ reason: 'Erreur' })).status,
    ).toBe(403);
    expect((await dgA.post(`/api/v1/deliberations/${ids.d}/reopen`).send({})).status).toBe(400);
    const before = await fx.owner.deliberationResult.findUniqueOrThrow({ where: { id: ids.r1 } });
    const reopened = await dgA
      .post(`/api/v1/deliberations/${ids.d}/reopen`)
      .send({ reason: 'Erreur de saisie signalée par le jury' });
    expect(reopened.status).toBe(200);
    expect(reopened.body).toMatchObject({
      status: 'jury',
      reopenCount: 1,
      minutesDocumentId: null,
    });
    expect(reopened.body.transitions.at(-1)).toMatchObject({
      from: 'published',
      to: 'jury',
      reason: 'Erreur de saisie signalée par le jury',
    });
    const revoked = await fx.owner.generatedDocument.findUniqueOrThrow({
      where: { id: before.bulletinDocumentId! },
    });
    expect(revoked.revokedAt).not.toBeNull();
    // Plus visible par l'étudiante.
    expect((await studentA.get(`/api/v1/students/${ids.s1}/results`)).body).toEqual([]);
    const changed = await deA.patch(`/api/v1/deliberation-results/${ids.r1}`).send({
      decision: 'admitted',
      appreciation: 'Félicitations',
    });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ locked: false, juryPoints: null, mention: 'Assez bien' });
  });
});
