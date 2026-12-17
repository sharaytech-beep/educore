/**
 * Tests d'intégration du module 07 (prompt 07, « Tests ») sur PostgreSQL : création avec matricule, doublons,
 * matricules en accès concurrent, une seule inscription principale par année (double cursus, changement de filière,
 * capacité), statuts tracés, tuteurs, pièces, conversion d'une admission (événement), import, réinscription en
 * masse, exports, isolation (404), refus (403) et portée de lecture.
 */
import { randomUUID } from 'node:crypto';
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
let regA: Agent;
let accA: Agent;
let teacherA: Agent;
let teacherUserId: string;
let dgB: Agent;
const ids: Record<string, string> = {};
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

const person = (lastName: string, firstName: string, extra: Record<string, unknown> = {}) => ({
  lastName,
  firstName,
  birthDate: '2005-03-14',
  sex: 'F',
  ...extra,
});

const enrollment = (classId: string | undefined, extra: Record<string, unknown> = {}) => ({
  academicYearId: ids.year,
  programId: ids.program,
  levelId: ids.level,
  classId,
  ...extra,
});

async function xlsx(rows: string[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Étudiants');
  sheet.addRow([
    'Nom',
    'Prénom(s)',
    'Date de naissance (JJ/MM/AAAA)',
    'Lieu de naissance',
    'Sexe (F/M)',
    'Nationalité',
    'Téléphone',
    'E-mail',
    'Adresse',
    'Code de la classe',
  ]);
  for (const r of rows) sheet.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('StuA');
  B = await fx.institution('StuB');
  const dgA = await signIn(
    app,
    fx,
    await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  regA = await signIn(app, fx, await fx.user('rega', role(A, 'registrar')));
  accA = await signIn(app, fx, await fx.user('acca', role(A, 'accountant')));
  const teacher = await fx.user('teachera', role(A, 'teacher'));
  teacherUserId = teacher.id;
  teacherA = await signIn(app, fx, teacher);
  dgB = await signIn(app, fx, await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true }));

  ids.year = (
    await dgA
      .post('/api/v1/academic-years')
      .send({ name: '2026-2027', startDate: '2026-10-01', endDate: '2027-07-31' })
  ).body.id;
  expect((await dgA.post(`/api/v1/academic-years/${ids.year}/set-current`)).status).toBe(200);
  ids.year2 = (
    await dgA
      .post('/api/v1/academic-years')
      .send({ name: '2027-2028', startDate: '2027-10-01', endDate: '2028-07-31' })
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
  ids.level2 = (
    await dgA
      .post(`/api/v1/programs/${ids.program}/levels`)
      .send({ code: 'L2', name: 'Licence 2', rank: 2 })
  ).body.id;
  ids.program2 = (
    await dgA
      .post('/api/v1/programs')
      .send({ degreeId: degree.body.id, code: 'SF', name: 'Sage-femme', type: 'professional' })
  ).body.id;
  ids.p2level = (
    await dgA
      .post(`/api/v1/programs/${ids.program2}/levels`)
      .send({ code: 'L1', name: 'Licence 1', rank: 1 })
  ).body.id;

  const cls = async (body: Record<string, unknown>) => {
    const res = await dgA.post('/api/v1/classes').send(body);
    expect(res.status).toBe(201);
    return res.body.id as string;
  };
  ids.classA = await cls({
    academicYearId: ids.year,
    programId: ids.program,
    levelId: ids.level,
    code: 'SI-L1-A',
    name: 'SI L1 A',
    capacity: 3,
  });
  ids.classB = await cls({
    academicYearId: ids.year,
    programId: ids.program,
    levelId: ids.level,
    code: 'SI-L1-B',
    name: 'SI L1 B',
  });
  ids.classSF = await cls({
    academicYearId: ids.year,
    programId: ids.program2,
    levelId: ids.p2level,
    code: 'SF-L1',
    name: 'SF L1',
  });
  ids.classNext = await cls({
    academicYearId: ids.year2,
    programId: ids.program,
    levelId: ids.level2,
    code: 'SI-L2',
    name: 'SI L2',
  });
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('dossiers et matricules', () => {
  it('crée un dossier inscrit : matricule, statut actif, historique', async () => {
    const res = await regA.post('/api/v1/students').send({
      student: person('Diop', 'Awa', { phone: '+221770000001' }),
      enrollment: enrollment(ids.classA),
    });
    expect(res.status).toBe(201);
    expect(res.body.matricule).toMatch(/^ETU\d{2}\d{5}$/);
    expect(res.body.status).toBe('active');
    expect(res.body.enrollments).toHaveLength(1);
    expect(res.body.enrollments[0].className).toBe('SI L1 A');
    expect(res.body.statusHistory.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      'pending',
      'active',
    ]);
    ids.awa = res.body.id;
  });

  it('signale les dossiers ressemblants, puis crée après confirmation', async () => {
    const dup = await regA.post('/api/v1/students').send({ student: person('DIOP', 'awa') });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('POSSIBLE_DUPLICATE');
    expect(dup.body.error.details.duplicates[0].reasons[0]).toContain('Même nom');
    const byPhone = await regA
      .get('/api/v1/students/duplicates')
      .query({ firstName: 'X', lastName: 'Y', phone: '+221770000001' });
    expect(byPhone.body[0].reasons).toContain('Même téléphone');

    const ok = await regA
      .post('/api/v1/students')
      .send({ student: person('Diop', 'Awa'), confirmDuplicate: true });
    expect(ok.status).toBe(201);
    expect(ok.body.status).toBe('pending');
    expect(ok.body.matricule).not.toBe('');
    ids.awa2 = ok.body.id;
  });

  it('attribue des matricules uniques en accès concurrent', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        regA
          .post('/api/v1/students')
          .send({ student: person(`Concurrent${i}`, `Etu${i}`, { birthDate: null }) }),
      ),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    const matricules = results.map((r) => r.body.matricule as string);
    expect(new Set(matricules).size).toBe(8);
  });

  it('valide les champs (422) et modifie le dossier', async () => {
    const bad = await regA
      .post('/api/v1/students')
      .send({ student: { firstName: '', lastName: 'X' } });
    expect(bad.status).toBe(400);
    const res = await regA
      .patch(`/api/v1/students/${ids.awa}`)
      .send({ birthPlace: 'Thiès', nationality: 'Sénégalaise' });
    expect(res.status).toBe(200);
    expect(res.body.birthPlace).toBe('Thiès');
  });

  it('liste avec recherche, filtre de classe et pagination', async () => {
    const res = await regA.get('/api/v1/students').query({ q: 'awa diop' });
    expect(res.body.meta.total).toBe(2);
    const byClass = await regA.get('/api/v1/students').query({ classId: ids.classA });
    expect(byClass.body.data.map((s: { id: string }) => s.id)).toEqual([ids.awa]);
    expect(byClass.body.data[0].enrollment.className).toBe('SI L1 A');
  });
});

describe('inscriptions', () => {
  it('une seule inscription principale par année ; double cursus en inscription secondaire', async () => {
    const again = await regA
      .post(`/api/v1/students/${ids.awa}/enrollments`)
      .send(enrollment(ids.classB));
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_ENROLLED');

    const orphan = await regA.post(`/api/v1/students/${ids.awa2}/enrollments`).send({
      ...enrollment(ids.classSF),
      programId: ids.program2,
      levelId: ids.p2level,
      isSecondary: true,
    });
    expect(orphan.body.error.code).toBe('NO_PRINCIPAL_ENROLLMENT');

    const second = await regA.post(`/api/v1/students/${ids.awa}/enrollments`).send({
      ...enrollment(ids.classSF),
      programId: ids.program2,
      levelId: ids.p2level,
      isSecondary: true,
    });
    expect(second.status).toBe(201);
    expect(
      second.body.enrollments.filter((e: { status: string }) => e.status === 'active'),
    ).toHaveLength(2);
  });

  it('refuse une classe incohérente (422) et une classe complète (409)', async () => {
    const wrong = await regA
      .post(`/api/v1/students/${ids.awa2}/enrollments`)
      .send(enrollment(ids.classSF));
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe('INCONSISTENT_STRUCTURE');

    // Capacité 3 : Awa y est déjà ; deux de plus remplissent la classe.
    const list = await regA.get('/api/v1/students').query({ q: 'Concurrent', pageSize: 5 });
    const [s1, s2, s3] = list.body.data as { id: string }[];
    expect(
      (await regA.post(`/api/v1/students/${s1!.id}/enrollments`).send(enrollment(ids.classA)))
        .status,
    ).toBe(201);
    expect(
      (await regA.post(`/api/v1/students/${s2!.id}/enrollments`).send(enrollment(ids.classA)))
        .status,
    ).toBe(201);
    const full = await regA
      .post(`/api/v1/students/${s3!.id}/enrollments`)
      .send(enrollment(ids.classA));
    expect(full.status).toBe(409);
    expect(full.body.error.code).toBe('CLASS_FULL');
    ids.s1 = s1!.id;
  });

  it('changement de filière : l’inscription précédente est close et liée', async () => {
    const res = await regA.post(`/api/v1/students/${ids.s1}/enrollments`).send({
      ...enrollment(ids.classSF),
      programId: ids.program2,
      levelId: ids.p2level,
      type: 'program_change',
    });
    expect(res.status).toBe(201);
    const statuses = res.body.enrollments.map(
      (e: { programName: string; status: string }) => `${e.programName}:${e.status}`,
    );
    expect(statuses).toContain('Sage-femme:active');
    expect(statuses).toContain('Soins infirmiers:completed');
  });

  it('change de classe, puis annule une inscription avec motif', async () => {
    const detail = await regA.get(`/api/v1/students/${ids.awa}`);
    const main = detail.body.enrollments.find((e: { isSecondary: boolean }) => !e.isSecondary);
    const moved = await regA.patch(`/api/v1/enrollments/${main.id}`).send({ classId: ids.classB });
    expect(moved.status).toBe(200);
    expect(moved.body.enrollments.find((e: { id: string }) => e.id === main.id).className).toBe(
      'SI L1 B',
    );

    const secondary = detail.body.enrollments.find((e: { isSecondary: boolean }) => e.isSecondary);
    expect((await regA.post(`/api/v1/enrollments/${secondary.id}/cancel`).send({})).status).toBe(
      400,
    );
    const cancelled = await regA
      .post(`/api/v1/enrollments/${secondary.id}/cancel`)
      .send({ reason: 'Erreur de saisie' });
    expect(cancelled.status).toBe(200);
    expect(
      cancelled.body.enrollments.find((e: { id: string }) => e.id === secondary.id).status,
    ).toBe('cancelled');
  });

  it('réinscription en masse : tout ou rien', async () => {
    const item = {
      studentId: ids.awa,
      programId: ids.program,
      levelId: ids.level2,
      classId: ids.classNext,
    };
    const ok = await regA
      .post('/api/v1/enrollments/bulk-reenroll')
      .send({ academicYearId: ids.year2, items: [item] });
    expect(ok.status).toBe(200);
    expect(ok.body.enrolled).toBe(1);
    const again = await regA
      .post('/api/v1/enrollments/bulk-reenroll')
      .send({ academicYearId: ids.year2, items: [{ ...item, studentId: ids.awa2 }, item] });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('BULK_REENROLL_FAILED');
    const awa2 = await regA.get(`/api/v1/students/${ids.awa2}`);
    expect(awa2.body.enrollments).toHaveLength(0);
  });
});

describe('statuts, tuteurs et pièces', () => {
  it('applique les transitions de statut avec motif obligatoire', async () => {
    expect(
      (await regA.post(`/api/v1/students/${ids.awa2}/status`).send({ status: 'graduated' })).status,
    ).toBe(400);
    const invalid = await regA
      .post(`/api/v1/students/${ids.awa2}/status`)
      .send({ status: 'graduated', reason: 'x' });
    expect(invalid.status).toBe(409);
    expect(invalid.body.error.code).toBe('INVALID_TRANSITION');
    const suspended = await regA
      .post(`/api/v1/students/${ids.s1}/status`)
      .send({ status: 'suspended', reason: 'Conseil de discipline' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.status).toBe('suspended');
    expect(suspended.body.statusHistory.at(-1).reason).toBe('Conseil de discipline');
    expect(suspended.body.allowedTransitions).toContain('active');
  });

  it('lie des tuteurs : un seul principal, fratrie visible', async () => {
    const first = await regA.post(`/api/v1/students/${ids.awa}/guardians`).send({
      relationship: 'mother',
      guardian: { firstName: 'Fatou', lastName: 'Diop', phone: '+221770000099' },
    });
    expect(first.status).toBe(201);
    expect(first.body.guardians[0].isPrimary).toBe(true);
    const guardianId = first.body.guardians[0].guardianId;

    const found = await regA.get('/api/v1/guardians').query({ q: 'fatou' });
    expect(found.body.map((g: { id: string }) => g.id)).toContain(guardianId);

    const sibling = await regA
      .post(`/api/v1/students/${ids.awa2}/guardians`)
      .send({ relationship: 'mother', guardianId });
    expect(sibling.status).toBe(201);
    expect(sibling.body.guardians[0].otherStudents[0].id).toBe(ids.awa);
    const twice = await regA
      .post(`/api/v1/students/${ids.awa2}/guardians`)
      .send({ relationship: 'mother', guardianId });
    expect(twice.body.error.code).toBe('GUARDIAN_ALREADY_LINKED');

    const father = await regA.post(`/api/v1/students/${ids.awa}/guardians`).send({
      relationship: 'father',
      isPrimary: true,
      guardian: { firstName: 'Moussa', lastName: 'Diop' },
    });
    const primaries = father.body.guardians.filter((g: { isPrimary: boolean }) => g.isPrimary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0].firstName).toBe('Moussa');

    const link = father.body.guardians.find((g: { firstName: string }) => g.firstName === 'Fatou');
    const updated = await regA
      .patch(`/api/v1/student-guardians/${link.id}`)
      .send({ canViewFinance: false, guardian: { profession: 'Infirmière' } });
    expect(updated.body.guardians.find((g: { id: string }) => g.id === link.id)).toMatchObject({
      canViewFinance: false,
      profession: 'Infirmière',
    });
    const removed = await regA.delete(`/api/v1/student-guardians/${link.id}`);
    expect(removed.body.guardians).toHaveLength(1);
  });

  it('dépose, vérifie et retire une pièce ; la photo est servie après contrôle', async () => {
    const up = await regA
      .post(`/api/v1/students/${ids.awa}/documents`)
      .field('label', 'Certificat médical')
      .attach('file', PDF, { filename: 'certificat.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(201);
    const doc = up.body.documents[0];
    expect(doc.status).toBe('pending');
    const rejected = await regA
      .post(`/api/v1/students/${ids.awa}/documents/${doc.id}/review`)
      .send({ status: 'rejected' });
    expect(rejected.status).toBe(400);
    const ok = await regA
      .post(`/api/v1/students/${ids.awa}/documents/${doc.id}/review`)
      .send({ status: 'validated' });
    expect(ok.body.documents[0].status).toBe('validated');
    const file = await regA
      .get(`/api/v1/students/${ids.awa}/documents/${doc.id}/file`)
      .buffer(true);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    const gone = await regA.delete(`/api/v1/students/${ids.awa}/documents/${doc.id}`);
    expect(gone.body.documents).toHaveLength(0);

    expect((await regA.get(`/api/v1/students/${ids.awa}/photo`)).status).toBe(404);
    const notImage = await regA
      .put(`/api/v1/students/${ids.awa}/photo`)
      .attach('file', PDF, { filename: 'photo.pdf', contentType: 'application/pdf' });
    expect(notImage.status).toBe(415);
  });
});

describe('admission acceptée (module 06)', () => {
  it('crée l’étudiant, son matricule et son inscription, une seule fois', async () => {
    const applicant = await fx.user('admis');
    const applicationId = randomUUID();
    const payload = {
      applicationId,
      applicationNumber: 'CAND-26-00001',
      applicantUserId: applicant.id,
      academicYearId: ids.year,
      programId: ids.program2,
      levelId: ids.p2level,
      identity: {
        firstName: 'Mariama',
        lastName: 'Ba',
        birthDate: '2006-01-02',
        birthPlace: 'Kaolack',
        sex: 'F',
        nationality: 'Sénégalaise',
        address: null,
        phone: null,
        email: applicant.email,
      },
      academic: {
        lastDiploma: 'Baccalauréat',
        diplomaYear: 2025,
        previousSchool: 'Lycée',
        diplomaSeries: 'S2',
        diplomaAverage: 13.5,
      },
      documents: [],
    };
    for (let i = 0; i < 2; i++) {
      await fx.owner.domainEvent.create({
        data: { institutionId: A.id, type: 'admission.accepted', payload, actorUserId: null },
      });
    }
    // Base partagée entre fichiers de tests : une autre application peut avoir réservé un de ces événements.
    for (let k = 0; k < 200; k += 1) {
      await app.get(DomainEventsService).drain();
      const waiting = await fx.owner.domainEvent.count({
        where: { institutionId: A.id, processedAt: null, nextAttemptAt: { lte: new Date() } },
      });
      if (waiting === 0) break;
      await new Promise((done) => setTimeout(done, 50));
    }
    const list = await regA.get('/api/v1/students').query({ q: 'Mariama Ba' });
    expect(list.body.meta.total).toBe(1);
    const detail = await regA.get(`/api/v1/students/${list.body.data[0].id}`);
    expect(detail.body).toMatchObject({
      applicationId,
      hasAccount: true,
      status: 'active',
      birthPlace: 'Kaolack',
      lastDiploma: 'Baccalauréat',
    });
    expect(detail.body.matricule).toMatch(/^ETU/);
    // Une seule classe pour Sage-femme L1 : affectée d'office.
    expect(detail.body.enrollments[0]).toMatchObject({ className: 'SF L1', type: 'first' });
    const pending = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, processedAt: null },
    });
    expect(pending).toBe(0);
  });
});

describe('import', () => {
  it('fournit le modèle, prévisualise, refuse le tout-ou-rien en erreur, importe ligne par ligne', async () => {
    const template = await regA.get('/api/v1/students/import/template').buffer(true);
    expect(template.status).toBe(200);
    expect(template.headers['content-type']).toContain('spreadsheetml');

    const file = await xlsx([
      ['Ndiaye', 'Ousmane', '01/02/2004', 'Dakar', 'M', '', '', '', '', 'SI-L1-B'],
      ['Sow', 'Binta', '31/02/2004', '', 'F', '', '', '', '', ''],
      ['Diop', 'Awa', '14/03/2005', '', 'F', '', '', '', '', ''],
      ['Fall', 'Ibou', '', '', 'X', '', '', '', '', 'INCONNUE'],
    ]);
    const preview = await regA
      .post('/api/v1/students/import/preview')
      .field('academicYearId', ids.year!)
      .attach('file', file, 'etudiants.xlsx');
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({ total: 4, valid: 1, invalid: 3 });
    expect(preview.body.rows[1].errors[0]).toContain('Date de naissance');
    expect(preview.body.rows[2].duplicates.length).toBeGreaterThan(0);
    expect(preview.body.rows[3].errors.join(' ')).toContain('INCONNUE');

    const strict = await regA
      .post('/api/v1/students/import')
      .field('academicYearId', ids.year!)
      .field('mode', 'all_or_nothing')
      .attach('file', file, 'etudiants.xlsx');
    expect(strict.status).toBe(422);
    expect(strict.body.error.code).toBe('IMPORT_INVALID');

    const loose = await regA
      .post('/api/v1/students/import')
      .field('academicYearId', ids.year!)
      .field('mode', 'row_by_row')
      .attach('file', file, 'etudiants.xlsx');
    expect(loose.status).toBe(200);
    expect(loose.body).toMatchObject({ created: 1, enrolled: 1, skipped: 3 });
    const ousmane = await regA.get('/api/v1/students').query({ q: 'Ndiaye Ousmane' });
    expect(ousmane.body.data[0].enrollment.className).toBe('SI L1 B');
  });

  it('inscrit dans la classe choisie à l’écran les lignes sans code, et compte les effectifs', async () => {
    const classes = await regA.get('/api/v1/classes').query({ academicYearId: ids.year });
    const klass = classes.body.data.find((c: { code: string }) => c.code === 'SI-L1-B');
    const count = async () =>
      (await regA.get('/api/v1/students/class-counts').query({ academicYearId: ids.year })).body
        .classes[klass.id] ?? 0;
    const before = await count();
    const file = await xlsx([['Sarr', 'Coumba', '05/06/2004', '', 'F', '', '', '', '', '']]);
    const res = await regA
      .post('/api/v1/students/import')
      .field('academicYearId', ids.year!)
      .field('classId', klass.id)
      .attach('file', file, 'etudiants.xlsx');
    expect(res.body).toMatchObject({ created: 1, enrolled: 1 });
    expect(await count()).toBe(before + 1);

    // Une classe d'un autre établissement est introuvable ; les effectifs ne sortent pas de l'établissement.
    const other = await dgB
      .post('/api/v1/students/import/preview')
      .field('academicYearId', ids.year!)
      .field('classId', klass.id)
      .attach('file', file, 'etudiants.xlsx');
    expect(other.status).toBe(404);
    const leaked = await dgB
      .get('/api/v1/students/class-counts')
      .query({ academicYearId: ids.year });
    expect(leaked.body).toEqual({ classes: {}, unassigned: {} });
  });

  it('refuse un fichier qui ne suit pas le modèle', async () => {
    const res = await regA
      .post('/api/v1/students/import/preview')
      .attach('file', Buffer.from('a;b\n1;2\n'), 'x.csv');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IMPORT_FILE_INVALID');
  });
});

describe('exports, isolation, permissions et portée', () => {
  it('exporte la liste en Excel et en PDF', async () => {
    const x = await regA.get('/api/v1/students/export').buffer(true);
    expect(x.status).toBe(200);
    expect(x.headers['content-type']).toContain('spreadsheetml');
    const p = await regA.get('/api/v1/students/export.pdf').buffer(true);
    expect(p.status).toBe(200);
    expect(p.headers['content-type']).toBe('application/pdf');
  });

  it('un autre établissement ne voit rien (404)', async () => {
    expect((await dgB.get(`/api/v1/students/${ids.awa}`)).status).toBe(404);
    expect((await dgB.patch(`/api/v1/students/${ids.awa}`).send({ notes: 'x' })).status).toBe(404);
    expect((await dgB.get(`/api/v1/students/${ids.awa}/photo`)).status).toBe(404);
    expect((await dgB.get('/api/v1/students')).body.data).toHaveLength(0);
  });

  it('un rôle non autorisé reçoit 403', async () => {
    expect((await accA.post('/api/v1/students').send({ student: person('X', 'Y') })).status).toBe(
      403,
    );
    expect(
      (
        await accA
          .post(`/api/v1/students/${ids.awa}/status`)
          .send({ status: 'suspended', reason: 'x' })
      ).status,
    ).toBe(403);
    expect((await teacherA.post('/api/v1/students/import/preview')).status).toBe(403);
  });

  it('un enseignant ne lit que les étudiants des classes de sa portée', async () => {
    expect((await teacherA.get('/api/v1/students')).body.data).toHaveLength(0);
    expect((await teacherA.get(`/api/v1/students/${ids.awa}`)).status).toBe(404);
    await fx.owner.userRole.updateMany({
      where: { userId: teacherUserId, institutionId: A.id },
      data: { scopeType: 'class', scopeId: ids.classB },
    });
    const list = await teacherA.get('/api/v1/students');
    expect(list.status).toBe(200);
    const visible = list.body.data.map((s: { id: string }) => s.id);
    expect(visible).toContain(ids.awa);
    expect(visible).not.toContain(ids.awa2);
    expect((await teacherA.get(`/api/v1/students/${ids.awa}`)).status).toBe(200);
  });
});

describe('espace étudiant ouvert depuis la fiche (module 17)', () => {
  const http = () => request(app.getHttpServer());
  const accEmail = () => fx.email('acca');

  it('invite l’étudiant, qui crée son compte et arrive dans son espace', async () => {
    const email = fx.email('etu-awa');
    const open = await regA.post(`/api/v1/students/${ids.awa}/account`).send({ email });
    expect(open.status).toBe(200);
    expect(open.body.status).toBe('invited');
    expect(open.body.student.hasAccount).toBe(false);
    expect(open.body.student.account.invitation.email).toBe(email);

    const message = [...mail.sent].reverse().find((m) => m.to === email)!;
    expect(message.subject).toContain('espace étudiant');
    const token = mail.lastToken(email);

    // Renvoyer : l'ancien lien ne fonctionne plus.
    expect((await regA.post(`/api/v1/students/${ids.awa}/account`).send({ email })).status).toBe(
      200,
    );
    expect(mail.lastToken(email)).not.toBe(token);
    const stale = await http()
      .post('/api/v1/invitations/accept')
      .send({ token, firstName: 'Awa', lastName: 'Diop', password: 'Bienvenue-2026' });
    expect(stale.status).toBe(404);

    // Identité reprise du dossier : l'étudiant ne choisit que son mot de passe.
    const dossier = await fx.owner.student.findUniqueOrThrow({
      where: { id: ids.awa },
      select: { firstName: true, lastName: true },
    });
    const preview = await http().get(`/api/v1/invitations/${mail.lastToken(email)}`);
    expect(preview.body.holder).toEqual(dossier);
    const accept = await http()
      .post('/api/v1/invitations/accept')
      .send({ token: mail.lastToken(email), password: 'Bienvenue-2026' });
    expect(accept.status).toBe(204);
    const created = await fx.owner.user.findUnique({ where: { email } });
    expect(created).toMatchObject(dossier);

    const student = request.agent(app.getHttpServer());
    const login = await student
      .post('/api/v1/auth/login')
      .send({ email, password: 'Bienvenue-2026' });
    expect(login.body.state).toBe('active');
    const me = await student.get('/api/v1/portal/me');
    expect(me.status).toBe(200);
    expect(me.body.portals).toContain('student');
    expect(me.body.student.id).toBe(ids.awa);

    const detail = await regA.get(`/api/v1/students/${ids.awa}`);
    expect(detail.body.hasAccount).toBe(true);
    expect(detail.body.account).toEqual({ email, invitation: null });

    const again = await regA.post(`/api/v1/students/${ids.awa}/account`).send({ email });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('STUDENT_ALREADY_LINKED');

    // Un compte n'est l'étudiant que d'un seul dossier.
    const twice = await regA.post(`/api/v1/students/${ids.awa2}/account`).send({ email });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('ACCOUNT_ALREADY_LINKED');
  });

  it('relie tout de suite le compte d’un membre de l’établissement, puis retire l’accès', async () => {
    const open = await regA
      .post(`/api/v1/students/${ids.awa2}/account`)
      .send({ email: accEmail().toUpperCase() });
    expect(open.status).toBe(200);
    expect(open.body.status).toBe('linked');
    expect(open.body.student.account.email).toBe(accEmail());
    expect(mail.sent.at(-1)?.subject).toContain('espace étudiant');
    const me = await accA.get('/api/v1/portal/me');
    expect(me.body.student.id).toBe(ids.awa2);
    expect(me.body.staff).toBe(true);

    const close = await regA.delete(`/api/v1/students/${ids.awa2}/account`);
    expect(close.status).toBe(200);
    expect(close.body.hasAccount).toBe(false);
    expect((await accA.get('/api/v1/portal/me')).body.student).toBeNull();
    const roles = await fx.owner.userRole.findMany({
      where: { user: { email: accEmail() }, institutionId: A.id },
      select: { roleId: true },
    });
    expect(roles.map((r) => r.roleId)).not.toContain(A.roles.student);
  });

  it('refuse sans la permission (403) et hors de l’établissement (404)', async () => {
    const email = fx.email('etu-x');
    expect((await accA.post(`/api/v1/students/${ids.awa2}/account`).send({ email })).status).toBe(
      403,
    );
    expect((await dgB.post(`/api/v1/students/${ids.awa2}/account`).send({ email })).status).toBe(
      404,
    );
    expect((await dgB.delete(`/api/v1/students/${ids.awa}/account`)).status).toBe(404);
    const invalid = await regA
      .post(`/api/v1/students/${ids.awa2}/account`)
      .send({ email: 'pas-un-email' });
    expect(invalid.status).toBe(400);
  });
});

describe('envoi groupé des invitations à l’espace étudiant', () => {
  it('fait le bilan de la liste, envoie par lot et signale les dossiers sans adresse', async () => {
    const email = fx.email('etu-lot');
    const withEmail = await regA
      .post('/api/v1/students')
      .send({ student: person('Lot', 'Mariama', { email }), confirmDuplicate: true });
    const withoutEmail = await regA
      .post('/api/v1/students')
      .send({ student: person('Lot', 'Ousmane'), confirmDuplicate: true });
    expect(withEmail.status).toBe(201);
    expect(withoutEmail.status).toBe(201);

    const preview = await regA.get('/api/v1/students/accounts/preview');
    expect(preview.status).toBe(200);
    const ids_ = (list: { id: string }[]) => list.map((t) => t.id);
    expect(ids_(preview.body.toInvite)).toContain(withEmail.body.id);
    expect(ids_(preview.body.withoutEmail)).toContain(withoutEmail.body.id);
    expect(ids_(preview.body.toInvite)).not.toContain(ids.awa);
    expect(preview.body.linked).toBeGreaterThanOrEqual(1);

    const sent = await regA.post('/api/v1/students/accounts').send({
      studentIds: [withEmail.body.id, withoutEmail.body.id, ids.awa],
    });
    expect(sent.status).toBe(200);
    expect(sent.body.results.map((r: { status: string }) => r.status)).toEqual([
      'invited',
      'error',
      'skipped',
    ]);
    expect(mail.lastToken(email)).toBeTruthy();

    const after = await regA.get('/api/v1/students/accounts/preview');
    expect(ids_(after.body.pending)).toContain(withEmail.body.id);
    expect(ids_(after.body.toInvite)).not.toContain(withEmail.body.id);
  });

  it('refuse sans la permission (403) ; un autre établissement ne trouve pas les dossiers', async () => {
    expect((await accA.get('/api/v1/students/accounts/preview')).status).toBe(403);
    expect(
      (await accA.post('/api/v1/students/accounts').send({ studentIds: [ids.awa2] })).status,
    ).toBe(403);
    const other = await dgB.post('/api/v1/students/accounts').send({ studentIds: [ids.awa2] });
    expect(other.status).toBe(200);
    expect(other.body.results[0]).toMatchObject({
      status: 'error',
      message: 'Étudiant introuvable.',
    });
    const previewB = await dgB.get('/api/v1/students/accounts/preview');
    expect(JSON.stringify(previewB.body)).not.toContain(ids.awa2);
  });
});
