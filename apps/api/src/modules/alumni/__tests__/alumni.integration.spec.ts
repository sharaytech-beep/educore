/**
 * Anciens étudiants (module 23c), sur PostgreSQL : candidats au diplôme (délibération annuelle publiée du dernier
 * niveau, rattrapage, passage manuel), confirmation par la scolarité, profil volontaire avec consentement et retrait
 * qui efface, annuaire réservé à ceux qui y figurent, offres et notification, statistiques masquées, import Excel,
 * permissions, isolation des établissements, module désactivé.
 */
import type { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';
import { DomainEventsService } from '../../../core/events/domain-events.service';

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
let A: Inst;
let B: Inst;
let dgA: Agent;
let scoA: Agent;
let deA: Agent;
let profA: Agent;
let alum: Agent;
let otherStudent: Agent;
let dgB: Agent;
let alumUser: Awaited<ReturnType<Fixtures['user']>>;
const ids: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const date = (iso: string) => new Date(`${iso}T00:00:00Z`);

async function drain(): Promise<void> {
  for (let k = 0; k < 50; k += 1) {
    await app.get(DomainEventsService).drain();
    const pending = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, processedAt: null, nextAttemptAt: { lte: new Date() } },
    });
    if (pending === 0) return;
  }
}

async function workbook(rows: Array<Array<string | number>>): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Anciens');
  sheet.addRow([
    'Nom',
    'Prénom(s)',
    'Formation (code ou intitulé)',
    'Année du diplôme',
    'Mention',
    'Matricule',
    'E-mail',
    'Téléphone',
  ]);
  for (const r of rows) sheet.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('AluA');
  B = await fx.institution('AluB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('al-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  scoA = await signIn(app, fx, await fx.user('al-sco', role(A, 'registrar')));
  deA = await signIn(
    app,
    fx,
    await fx.user('al-de', { ...role(A, 'academic_director'), mfa: true }),
  );
  profA = await signIn(app, fx, await fx.user('al-prof', role(A, 'teacher')));
  dgB = await signIn(
    app,
    fx,
    await fx.user('al-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  alumUser = await fx.user('al-ancien', role(A, 'student'));
  const otherUser = await fx.user('al-etu', role(A, 'student'));

  // Formation en deux niveaux ; la délibération annuelle publiée du L2 fait les diplômés.
  const o = fx.owner;
  const inst = A.id;
  const year = await o.academicYear.create({
    data: {
      institutionId: inst,
      name: `2025-2026 ${fx.run}`,
      startDate: date('2025-10-01'),
      endDate: date('2026-07-31'),
    },
  });
  const degree = await o.degree.create({
    data: { institutionId: inst, code: 'LIC', name: 'Licence', system: 'lmd' },
  });
  const program = await o.program.create({
    data: {
      institutionId: inst,
      degreeId: degree.id,
      code: 'INF',
      name: 'Licence en soins infirmiers',
      type: 'professional',
    },
  });
  ids.program = program.id;
  const l1 = await o.level.create({
    data: { institutionId: inst, programId: program.id, code: 'L1', name: 'L1', rank: 1 },
  });
  const l2 = await o.level.create({
    data: { institutionId: inst, programId: program.id, code: 'L2', name: 'L2', rank: 2 },
  });
  const klass = (code: string, levelId: string) =>
    o.academicClass.create({
      data: {
        institutionId: inst,
        academicYearId: year.id,
        programId: program.id,
        levelId,
        code,
        name: code,
      },
    });
  const k1 = await klass('INF-L1', l1.id);
  const k2 = await klass('INF-L2', l2.id);
  const student = async (n: string, status: string, userId: string | null = null) => {
    const s = await o.student.create({
      data: {
        institutionId: inst,
        matricule: `AL-${fx.run}-${n}`,
        firstName: `Prénom${n}`,
        lastName: `NOM${n}`,
        status: status as never,
        userId,
        email: `etu${n}-${fx.run}@test.local`,
      },
    });
    ids[`s${n}`] = s.id;
    return s;
  };
  const s1 = await student('1', 'active', alumUser.id);
  const s2 = await student('2', 'active');
  const s3 = await student('3', 'suspended');
  const s4 = await student('4', 'active');
  const s5 = await student('5', 'active');
  const s6 = await student('6', 'active', otherUser.id);
  const s7 = await student('7', 'graduated');
  for (const [s, k] of [
    [s1, k2],
    [s2, k2],
    [s3, k2],
    [s4, k1],
    [s5, k2],
    [s6, k1],
    [s7, k2],
  ] as const) {
    await o.studentEnrollment.create({
      data: {
        institutionId: inst,
        studentId: s.id,
        academicYearId: year.id,
        programId: program.id,
        levelId: k.levelId,
        classId: k.id,
        type: 'first',
        status: s.status === 'graduated' ? 'completed' : 'active',
        enrolledOn: date('2025-10-05'),
      },
    });
  }
  const deliberation = async (
    classId: string,
    session: 'normal' | 'retake',
    results: Array<[string, string, string | null]>,
  ) => {
    const d = await o.deliberation.create({
      data: {
        institutionId: inst,
        academicYearId: year.id,
        classId,
        kind: 'year',
        session,
        title: `Année ${session} ${classId.slice(0, 4)}`,
        status: 'published',
        computedAt: new Date(),
        validatedAt: new Date(),
        publishedAt: new Date(),
      },
    });
    for (const [studentId, decision, mention] of results) {
      await o.deliberationResult.create({
        data: {
          institutionId: inst,
          deliberationId: d.id,
          studentId,
          average: 13,
          engineStatus: 'complete',
          proposedDecision: decision as never,
          decision: decision as never,
          mention,
          details: {},
        },
      });
    }
  };
  await deliberation(k2.id, 'normal', [
    [s1.id, 'admitted', 'Bien'],
    [s2.id, 'admitted', null],
    [s3.id, 'admitted', null],
    [s5.id, 'retake', null],
  ]);
  await deliberation(k2.id, 'retake', [[s5.id, 'admitted', 'Passable']]);
  await deliberation(k1.id, 'normal', [[s4.id, 'admitted', null]]);

  alum = await signIn(app, fx, alumUser);
  otherStudent = await signIn(app, fx, otherUser);
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('diplômés', () => {
  it('propose les admis du dernier niveau (rattrapage compris) et les dossiers passés « diplômé »', async () => {
    const res = await scoA.get('/api/v1/alumni/candidates');
    expect(res.status).toBe(200);
    const byId = new Map(res.body.map((c: { studentId: string }) => [c.studentId, c]));
    expect(byId.get(ids.s1)).toMatchObject({
      graduationYear: 2026,
      mention: 'Bien',
      source: 'deliberation',
      blocked: false,
    });
    expect(byId.get(ids.s5)).toMatchObject({ mention: 'Passable' });
    expect(byId.get(ids.s3)).toMatchObject({ blocked: true });
    expect(byId.get(ids.s7)).toMatchObject({ source: 'manual' });
    expect(byId.has(ids.s4)).toBe(false);
    expect(byId.has(ids.s6)).toBe(false);
  });

  it('la scolarité confirme : dossiers « diplômé », inscriptions closes, fiches créées', async () => {
    const res = await scoA.post('/api/v1/alumni/candidates/confirm').send({
      items: [ids.s1, ids.s2, ids.s3, ids.s7].map((studentId) => ({
        studentId,
        programId: ids.program,
      })),
    });
    expect(res.status).toBe(200);
    expect(res.body.graduated).toBe(3);
    expect(res.body.skipped).toEqual([
      { studentId: ids.s3, reason: expect.stringContaining('statut') },
    ]);
    const s1 = await fx.owner.student.findUniqueOrThrow({ where: { id: ids.s1 } });
    expect(s1.status).toBe('graduated');
    expect(
      await fx.owner.studentEnrollment.count({ where: { studentId: ids.s1, status: 'active' } }),
    ).toBe(0);
    const left = (await scoA.get('/api/v1/alumni/candidates')).body.map(
      (c: { studentId: string }) => c.studentId,
    );
    expect(left).toEqual(expect.arrayContaining([ids.s3, ids.s5]));
    expect(left).not.toContain(ids.s1);

    const again = await scoA
      .post('/api/v1/alumni/candidates/confirm')
      .send({ items: [{ studentId: ids.s1, programId: ids.program }] });
    expect(again.body).toMatchObject({ graduated: 0, skipped: [{ studentId: ids.s1 }] });

    const list = await scoA.get('/api/v1/alumni/records?source=deliberation');
    expect(list.body.meta.total).toBe(2);
    const first = list.body.data.find((r: { studentId: string }) => r.studentId === ids.s1);
    expect(first).toMatchObject({
      hasAccount: true,
      hasProfile: false,
      programName: 'Licence en soins infirmiers',
    });
    ids.record = first.id;
  });

  it('droits : enseignant et directeur des études n’ont pas la main sur les diplômés', async () => {
    expect((await profA.get('/api/v1/alumni/candidates')).status).toBe(403);
    expect((await deA.get('/api/v1/alumni/candidates')).status).toBe(403);
    expect((await deA.get('/api/v1/alumni/overview')).status).toBe(200);
    expect((await scoA.get('/api/v1/alumni/stats')).status).toBe(403);
  });
});

describe('espace anciens', () => {
  it('un étudiant sans diplôme n’y entre pas', async () => {
    const res = await otherStudent.get('/api/v1/alumni/me');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_ALUMNI');
  });

  it('le profil exige le consentement, puis s’enregistre', async () => {
    const me = await alum.get('/api/v1/alumni/me');
    expect(me.status).toBe(200);
    expect(me.body.records).toHaveLength(1);
    expect(me.body.profile.consentedAt).toBeNull();

    const noConsent = await alum
      .put('/api/v1/alumni/me/profile')
      .send({ situation: 'job_seeking', directoryOptIn: true });
    expect(noConsent.status).toBe(400);
    const noEmployer = await alum
      .put('/api/v1/alumni/me/profile')
      .send({ consent: true, situation: 'employed' });
    expect(noEmployer.status).toBe(400);

    const saved = await alum.put('/api/v1/alumni/me/profile').send({
      consent: true,
      situation: 'employed',
      employer: 'Hôpital Principal de Dakar',
      jobTitle: 'Infirmière',
      city: 'Dakar',
      directoryOptIn: false,
      offersOptIn: true,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.profile).toMatchObject({ situation: 'employed', offersOptIn: true });
    expect(saved.body.profile.consentedAt).not.toBeNull();
  });

  it('l’annuaire : il faut y figurer soi-même ; la direction le consulte', async () => {
    const refused = await alum.get('/api/v1/alumni/directory');
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('DIRECTORY_OPT_IN_REQUIRED');
    expect((await dgA.get('/api/v1/alumni/directory')).body.meta.total).toBe(0);

    await alum.put('/api/v1/alumni/me/profile').send({
      consent: true,
      situation: 'employed',
      employer: 'Hôpital Principal de Dakar',
      directoryOptIn: true,
      offersOptIn: true,
    });
    const dir = await alum.get('/api/v1/alumni/directory?q=hôpital');
    expect(dir.status).toBe(200);
    expect(dir.body.data).toEqual([
      expect.objectContaining({
        lastName: 'Test',
        employer: 'Hôpital Principal de Dakar',
        diplomas: [{ programName: 'Licence en soins infirmiers', graduationYear: 2026 }],
      }),
    ]);
    expect((await deA.get('/api/v1/alumni/directory')).body.meta.total).toBe(1);
    expect((await profA.get('/api/v1/alumni/directory')).status).toBe(403);
  });
});

describe('offres', () => {
  it('brouillon, publication avec notification aux anciens qui l’ont accepté, clôture', async () => {
    const created = await deA.post('/api/v1/alumni/offers').send({
      kind: 'job',
      title: 'Infirmier(ère) de nuit',
      organization: 'Clinique du Cap',
      location: 'Dakar',
      description: 'Poste en CDI, service de réanimation.',
      programId: ids.program,
      applyUrl: 'https://clinique.example/postuler',
    });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('draft');
    ids.offer = created.body.id;
    expect((await alum.get('/api/v1/alumni/me/offers')).body.meta.total).toBe(0);
    expect(
      (await deA.post('/api/v1/alumni/offers').send({ ...created.body, applyUrl: 'http://x' }))
        .status,
    ).toBe(400);

    const published = await deA.post(`/api/v1/alumni/offers/${ids.offer}/publish`);
    expect(published.status).toBe(200);
    expect(published.body.publishedAt).not.toBeNull();
    expect((await deA.post(`/api/v1/alumni/offers/${ids.offer}/publish`)).status).toBe(409);
    await drain();
    const note = await fx.owner.notification.findFirst({
      where: { institutionId: A.id, userId: alumUser.id, link: '/etudiant/anciens/offres' },
    });
    expect(note?.title).toContain('Infirmier(ère) de nuit');

    const visible = await alum.get('/api/v1/alumni/me/offers');
    expect(visible.body.data[0]).toMatchObject({
      title: 'Infirmier(ère) de nuit',
      programName: 'Licence en soins infirmiers',
    });
    expect((await alum.get('/api/v1/alumni/offers')).status).toBe(403);

    expect((await deA.post(`/api/v1/alumni/offers/${ids.offer}/close`)).body.status).toBe('closed');
    expect((await alum.get('/api/v1/alumni/me/offers')).body.meta.total).toBe(0);
  });
});

describe('consentement, statistiques, import', () => {
  it('retirer son consentement efface les données professionnelles et sort de l’annuaire', async () => {
    const res = await alum.delete('/api/v1/alumni/me/profile');
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({
      consentedAt: null,
      situation: null,
      employer: null,
      directoryOptIn: false,
    });
    const row = await fx.owner.alumniProfile.findFirstOrThrow({ where: { userId: alumUser.id } });
    expect(row).toMatchObject({ employer: null, jobTitle: null, city: null, offersOptIn: false });
    expect((await alum.get('/api/v1/alumni/directory')).status).toBe(403);
  });

  it('les statistiques sont agrégées et masquées sous 5 réponses', async () => {
    await alum.put('/api/v1/alumni/me/profile').send({ consent: true, situation: 'job_seeking' });
    const res = await deA.get('/api/v1/alumni/stats');
    expect(res.status).toBe(200);
    expect(res.body.minResponses).toBe(5);
    expect(res.body.rows[0]).toMatchObject({
      programId: ids.program,
      graduationYear: 2026,
      graduates: 3,
      respondents: 1,
      masked: true,
      situations: null,
      insertionRate: null,
    });
    const xlsx = await deA.get('/api/v1/alumni/stats/export').buffer(true);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
  });

  it('import des anciens d’avant EDUCORE : lignes valides, erreurs et doublons', async () => {
    const file = await workbook([
      ['Sarr', 'Aminata', 'INF', 2015, 'Bien', '', 'aminata@exemple.sn', ''],
      ['Fall', 'Moussa', 'BTS Santé communautaire', 2012, '', 'OLD-12', '', '77 000 00 00'],
      ['SARR', 'aminata', 'Licence en soins infirmiers', 2015, '', '', '', ''],
      ['Diallo', 'Ibrahima', 'INF', 'deux mille', '', '', '', ''],
    ]);
    const res = await scoA
      .post('/api/v1/alumni/records/import')
      .attach('file', file, 'anciens.xlsx');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ created: 2, duplicates: 1 });
    expect(res.body.errors).toEqual([{ line: 5, message: expect.stringContaining('Année') }]);
    const imported = await scoA.get('/api/v1/alumni/records?source=import');
    expect(imported.body.meta.total).toBe(2);
    const sarr = imported.body.data.find((r: { lastName: string }) => r.lastName === 'SARR');
    expect(sarr).toMatchObject({
      programId: ids.program,
      programName: 'Licence en soins infirmiers',
      hasAccount: false,
    });
    const fall = imported.body.data.find((r: { lastName: string }) => r.lastName === 'FALL');
    expect(fall).toMatchObject({ programId: null, programName: 'BTS Santé communautaire' });

    expect((await scoA.delete(`/api/v1/alumni/records/${fall.id}`)).status).toBe(204);
    const kept = await scoA.delete(`/api/v1/alumni/records/${ids.record}`);
    expect(kept.status).toBe(409);
    expect(kept.body.error.code).toBe('RECORD_NOT_REMOVABLE');
    const template = await scoA.get('/api/v1/alumni/records/import/template').buffer(true);
    expect(template.headers['content-type']).toContain('spreadsheetml');
    expect((await scoA.get('/api/v1/alumni/records/export').buffer(true)).status).toBe(200);
  });

  it('la scolarité corrige les coordonnées d’une fiche', async () => {
    const res = await scoA
      .patch(`/api/v1/alumni/records/${ids.record}`)
      .send({ email: 'Nouvelle.Adresse@Exemple.sn', phone: '+221 70 000 00 00' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: 'nouvelle.adresse@exemple.sn', hasProfile: true });
  });
});

describe('isolation et module', () => {
  it('l’établissement B ne voit rien de A (404)', async () => {
    expect((await dgB.get('/api/v1/alumni/records')).body.meta.total).toBe(0);
    expect((await dgB.get('/api/v1/alumni/candidates')).body).toEqual([]);
    expect(
      (await dgB.patch(`/api/v1/alumni/records/${ids.record}`).send({ phone: '1' })).status,
    ).toBe(404);
    expect((await dgB.post(`/api/v1/alumni/offers/${ids.offer}/close`)).status).toBe(404);
    expect((await dgB.get('/api/v1/alumni/directory')).body.meta.total).toBe(0);
    const offer = await dgB.post('/api/v1/alumni/offers').send({
      kind: 'internship',
      title: 'Stage',
      organization: 'X',
      description: 'Stage de 3 mois.',
      programId: ids.program,
    });
    expect(offer.status).toBe(404);
  });

  it('module désactivé : accès refusé, données conservées', async () => {
    await fx.owner.institutionModule.upsert({
      where: { institutionId_moduleCode: { institutionId: A.id, moduleCode: 'alumni' } },
      create: { institutionId: A.id, moduleCode: 'alumni', enabled: false },
      update: { enabled: false },
    });
    expect((await scoA.get('/api/v1/alumni/records')).status).toBe(403);
    expect((await alum.get('/api/v1/alumni/me')).status).toBe(403);
    expect(await fx.owner.alumniRecord.count({ where: { institutionId: A.id } })).toBe(5);
    await fx.owner.institutionModule.update({
      where: { institutionId_moduleCode: { institutionId: A.id, moduleCode: 'alumni' } },
      data: { enabled: true },
    });
    expect((await scoA.get('/api/v1/alumni/records')).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/api/v1/alumni/me')).status).toBe(401);
  });
});
