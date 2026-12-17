/**
 * Tests d'intégration du module 08 (prompt 08, « Tests ») sur PostgreSQL et Chromium : émission (numéro, empreinte
 * stable, code de vérification unique et non devinable), vérification publique sans fuite de données, limite de
 * débit, révocation, données figées garanties par la base, modèles personnalisés, demandes, cartes, isolation (404)
 * et refus (403).
 */
import { createHash, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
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
let teacherA: Agent;
let studentA: Agent;
let dgB: Agent;
type Key =
  | 'awa'
  | 'awaMatricule'
  | 'binta'
  | 'cert'
  | 'certCode'
  | 'class'
  | 'level'
  | 'pending'
  | 'program'
  | 'request'
  | 'revoked'
  | 'year';
const ids = {} as Record<Key, string>;

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

const binary = (res: request.Response, callback: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

async function issue(agent: Agent, studentId: string, templateKey: string, purpose?: string) {
  return agent
    .post(`/api/v1/students/${studentId}/issued-documents`)
    .send({ templateKey, purpose });
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('DocA');
  B = await fx.institution('DocB');
  dgA = await signIn(app, fx, await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }));
  regA = await signIn(app, fx, await fx.user('rega', role(A, 'registrar')));
  teacherA = await signIn(app, fx, await fx.user('teachera', role(A, 'teacher')));
  dgB = await signIn(app, fx, await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true }));
  const studentUser = await fx.user('etua', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);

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
  ids.class = (
    await dgA.post('/api/v1/classes').send({
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      code: 'SI-L1',
      name: 'SI L1',
    })
  ).body.id;
  const enrolled = async (lastName: string, firstName: string) => {
    const res = await regA.post('/api/v1/students').send({
      student: { lastName, firstName, birthDate: '2005-03-14', birthPlace: 'Thiès', sex: 'F' },
      enrollment: {
        academicYearId: ids.year,
        programId: ids.program,
        levelId: ids.level,
        classId: ids.class,
      },
    });
    expect(res.status).toBe(201);
    return res.body as { id: string; matricule: string };
  };
  const awa = await enrolled('Ndiaye', 'Aminata');
  ids.awa = awa.id;
  ids.awaMatricule = awa.matricule;
  ids.binta = (await enrolled('Sarr', 'Binta')).id;
  const pending = await regA.post('/api/v1/students').send({
    student: { lastName: 'Fall', firstName: 'Modou', sex: 'M' },
  });
  expect(pending.status).toBe(201);
  ids.pending = pending.body.id;
  // Le compte étudiant est celui d'Aminata.
  await fx.owner.student.update({ where: { id: ids.awa }, data: { userId: studentUser.id } });
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('émission et registre', () => {
  it('émet un certificat de scolarité : numéro, validité, empreinte du PDF stable', async () => {
    const res = await issue(regA, ids.awa, 'students.school_certificate', 'Demande de bourse');
    expect(res.status).toBe(201);
    expect(res.body.number).toMatch(/^DOC-\d{4}-\d{6}$/);
    expect(res.body.status).toBe('valid');
    expect(res.body.validUntil).toBe('2027-07-31');
    expect(res.body.holderName).toBe('NDIAYE Aminata');
    expect(res.body.verificationUrl).toMatch(/^http:\/\/localhost:3000\/verifier\/[A-Z2-9]{20}$/);
    ids.cert = res.body.id;
    ids.certCode = res.body.verificationUrl.split('/').pop();

    const first = await regA.get(`/api/v1/documents/${ids.cert}/file`).buffer().parse(binary);
    expect(first.status).toBe(200);
    expect(first.headers['content-type']).toContain('application/pdf');
    const second = await regA.get(`/api/v1/documents/${ids.cert}/file`).buffer().parse(binary);
    const row = await fx.owner.generatedDocument.findUniqueOrThrow({ where: { id: ids.cert } });
    expect(sha(first.body as Buffer)).toBe(row.sha256);
    expect(sha(second.body as Buffer)).toBe(row.sha256);
    // Données figées : ce qui a servi au rendu, sans image embarquée.
    expect(row.data).toMatchObject({
      student: { matricule: ids.awaMatricule, lastName: 'NDIAYE' },
      enrollment: { program: 'Soins infirmiers', academicYear: '2026-2027' },
      purpose: 'Demande de bourse',
    });
  });

  it('attribue des numéros et des codes de vérification tous différents', async () => {
    const res = await issue(regA, ids.awa, 'students.enrollment_certificate');
    expect(res.status).toBe(201);
    const other = await fx.owner.generatedDocument.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    const cert = await fx.owner.generatedDocument.findUniqueOrThrow({ where: { id: ids.cert } });
    expect(other.number).not.toBe(cert.number);
    expect(other.verificationCode).not.toBe(cert.verificationCode);
    expect(other.verificationCode).toMatch(/^[A-HJ-NP-Z2-9]{20}$/);
  });

  it('refuse un document à un étudiant non actif ou sans inscription', async () => {
    const res = await issue(regA, ids.pending, 'students.school_certificate');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STUDENT_NOT_ACTIVE');
  });

  it('liste et filtre le registre', async () => {
    const all = await regA.get(`/api/v1/documents?studentId=${ids.awa}`);
    expect(all.status).toBe(200);
    expect(all.body.meta.total).toBe(2);
    const byNumber = await regA.get(`/api/v1/documents?q=${all.body.data[0].number}`);
    expect(byNumber.body.data).toHaveLength(1);
  });
});

describe('vérification publique', () => {
  it('affiche le document sans aucune donnée confidentielle', async () => {
    const res = await request(app.getHttpServer()).get(`/api/v1/public/verify/${ids.certCode}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(
      [
        'holderName',
        'institutionCity',
        'institutionName',
        'issuedAt',
        'number',
        'revokedAt',
        'status',
        'title',
        'validUntil',
      ].sort(),
    );
    expect(res.body.status).toBe('valid');
    expect(res.body.title).toBe('Certificat de scolarité');
    expect(res.body.holderName).toBe('N***** A******');
    const text = JSON.stringify(res.body);
    for (const secret of ['Aminata', 'NDIAYE', ids.awaMatricule!, 'Thiès', '2005', 'bourse']) {
      expect(text).not.toContain(secret);
    }
  });

  it('répond 404 à un code inconnu ou mal formé, sans distinction', async () => {
    const http = request(app.getHttpServer());
    const unknown = await http.get('/api/v1/public/verify/ABCDEFGHJKMNPQRSTUVW');
    const malformed = await http.get('/api/v1/public/verify/1234');
    expect(unknown.status).toBe(404);
    expect(malformed.status).toBe(404);
    expect(unknown.body).toEqual(malformed.body);
  });

  it('limite le débit des vérifications par adresse IP', async () => {
    const limited = await createTestApp(testEnv({ RATE_LIMIT_FACTOR: '1' }), mail);
    try {
      const http = request(limited.getHttpServer());
      const statuses: number[] = [];
      for (let i = 0; i < 32; i++) {
        statuses.push((await http.get('/api/v1/public/verify/ABCDEFGHJKMNPQRSTUVW')).status);
      }
      expect(statuses.slice(0, 30).every((s) => s === 404)).toBe(true);
      expect(statuses.slice(30)).toEqual([429, 429]);
    } finally {
      await limited.close();
    }
  });
});

describe('révocation et données figées', () => {
  it('exige un motif, puis affiche le document comme révoqué', async () => {
    const doc = await issue(regA, ids.binta, 'students.school_certificate');
    ids.revoked = doc.body.id;
    const code = doc.body.verificationUrl.split('/').pop();
    expect(
      (await regA.post(`/api/v1/documents/${ids.revoked}/revoke`).send({ reason: '' })).status,
    ).toBe(400);
    const res = await regA
      .post(`/api/v1/documents/${ids.revoked}/revoke`)
      .send({ reason: 'Erreur sur la formation' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('revoked');
    expect(res.body.revokeReason).toBe('Erreur sur la formation');
    const pub = await request(app.getHttpServer()).get(`/api/v1/public/verify/${code}`);
    expect(pub.body.status).toBe('revoked');
    expect(pub.body.revokedAt).toBeTruthy();
    expect(JSON.stringify(pub.body)).not.toContain('Erreur sur la formation');
    const again = await regA
      .post(`/api/v1/documents/${ids.revoked}/revoke`)
      .send({ reason: 'encore' });
    expect(again.status).toBe(409);
  });

  it('la base refuse la suppression et la modification d’un document émis', async () => {
    await expect(fx.owner.generatedDocument.delete({ where: { id: ids.cert } })).rejects.toThrow();
    await expect(
      fx.owner.generatedDocument.update({
        where: { id: ids.cert },
        data: { holderName: 'Autre personne' },
      }),
    ).rejects.toThrow();
  });
});

describe('modèles personnalisés', () => {
  it('liste les modèles personnalisables', async () => {
    const res = await dgA.get('/api/v1/document-templates');
    expect(res.status).toBe(200);
    const keys = res.body.map((t: { key: string }) => t.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'students.school_certificate',
        'students.enrollment_certificate',
        'students.card',
      ]),
    );
  });

  it('refuse une variable inconnue, enregistre une version, l’utilise, puis revient au défaut', async () => {
    const key = 'students.school_certificate';
    const bad = await dgA
      .put(`/api/v1/document-templates/${key}`)
      .send({ title: 'Certificat', body: '<p>{{student.salaire}}</p>' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('TEMPLATE_INVALID');

    const saved = await dgA.put(`/api/v1/document-templates/${key}`).send({
      title: 'Certificat de scolarité — {{enrollment.academicYear}}',
      body: '<p>{{student.civility}} {{student.fullName}} ({{student.matricule}}) est inscrite.</p>',
    });
    expect(saved.status).toBe(200);
    expect(saved.body.customized).toBe(true);
    expect(saved.body.version).toBe(1);

    const preview = await dgA
      .post(`/api/v1/document-templates/${key}/preview`)
      .send({ title: 'Essai', body: '<p>{{student.fullName}}</p>' })
      .buffer()
      .parse(binary);
    expect(preview.status).toBe(200);
    expect((preview.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');

    const doc = await issue(regA, ids.awa, key);
    expect(doc.body.title).toBe('Certificat de scolarité — 2026-2027');
    const row = await fx.owner.generatedDocument.findUniqueOrThrow({ where: { id: doc.body.id } });
    expect(row.templateVersion).toBe(1);

    const reset = await dgA.delete(`/api/v1/document-templates/${key}`);
    expect(reset.body.customized).toBe(false);
    expect(reset.body.title).toBe('Certificat de scolarité');
  });
});

describe('demandes de documents', () => {
  it('l’étudiant demande pour lui-même, jamais pour un autre ; pas de doublon en attente', async () => {
    const own = await studentA.post('/api/v1/document-requests').send({
      studentId: ids.awa,
      templateKey: 'students.school_certificate',
      purpose: 'Stage',
    });
    expect(own.status).toBe(201);
    expect(own.body.status).toBe('pending');
    ids.request = own.body.id;
    const other = await studentA
      .post('/api/v1/document-requests')
      .send({ studentId: ids.binta, templateKey: 'students.school_certificate' });
    expect(other.status).toBe(404);
    const dup = await studentA
      .post('/api/v1/document-requests')
      .send({ studentId: ids.awa, templateKey: 'students.school_certificate' });
    expect(dup.status).toBe(409);
    const mine = await studentA.get('/api/v1/document-requests');
    expect(mine.body.data.every((r: { studentId: string }) => r.studentId === ids.awa)).toBe(true);
  });

  it('l’étudiant ne valide pas ; la scolarité valide et le document est généré', async () => {
    expect(
      (
        await studentA
          .post(`/api/v1/document-requests/${ids.request}/review`)
          .send({ decision: 'approve' })
      ).status,
    ).toBe(403);
    const res = await regA
      .post(`/api/v1/document-requests/${ids.request}/review`)
      .send({ decision: 'approve' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('approved');
    expect(res.body.documentId).toBeTruthy();
    const doc = await studentA.get(`/api/v1/documents/${res.body.documentId}`);
    expect(doc.status).toBe(200);
    expect(doc.body.studentId).toBe(ids.awa);
    const twice = await regA
      .post(`/api/v1/document-requests/${ids.request}/review`)
      .send({ decision: 'reject', note: 'trop tard' });
    expect(twice.status).toBe(409);
  });

  it('un refus exige un motif ; l’auteur peut annuler sa demande en attente', async () => {
    const req = await studentA
      .post('/api/v1/document-requests')
      .send({ studentId: ids.awa, templateKey: 'students.enrollment_certificate' });
    expect(
      (
        await regA
          .post(`/api/v1/document-requests/${req.body.id}/review`)
          .send({ decision: 'reject' })
      ).status,
    ).toBe(400);
    const cancelled = await studentA.post(`/api/v1/document-requests/${req.body.id}/cancel`);
    expect(cancelled.status).toBe(201);
    expect(cancelled.body.status).toBe('cancelled');
  });

  it('relevé demandé par l’étudiant : délivré en remettant un relevé déjà émis (D-106)', async () => {
    const req = await studentA.post('/api/v1/document-requests').send({
      studentId: ids.awa,
      templateKey: 'deliberations.transcript',
      purpose: 'Relevé du semestre 1 pour une bourse',
    });
    expect(req.status).toBe(201);
    const review = (body: object) =>
      regA.post(`/api/v1/document-requests/${req.body.id}/review`).send(body);

    // Sans document choisi, ou avec un document qui n'est pas un relevé : refus, la demande reste ouverte.
    expect((await review({ decision: 'approve' })).status).toBe(400);
    const wrong = await review({ decision: 'approve', documentId: ids.cert });
    expect(wrong.status).toBe(409);
    expect(wrong.body.error.code).toBe('DOCUMENT_MISMATCH');

    // Relevé émis depuis les délibérations (simulé : même fichier, modèle de relevé).
    const cert = await fx.owner.generatedDocument.findUniqueOrThrow({ where: { id: ids.cert } });
    const transcript = await fx.owner.generatedDocument.create({
      data: {
        institutionId: cert.institutionId,
        number: `REL-${randomUUID().slice(0, 8)}`,
        templateKey: 'deliberations.transcript_components',
        title: 'Relevé de notes — Semestre 1',
        studentId: ids.awa,
        holderName: cert.holderName,
        data: {},
        fileId: cert.fileId,
        sha256: cert.sha256,
        verificationCode: randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase(),
      },
    });
    const ok = await review({ decision: 'approve', documentId: transcript.id });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ status: 'approved', documentId: transcript.id });
    expect((await studentA.get(`/api/v1/documents/${transcript.id}`)).status).toBe(200);

    // Le même relevé peut répondre à une seconde demande.
    const again = await studentA
      .post('/api/v1/document-requests')
      .send({ studentId: ids.awa, templateKey: 'deliberations.transcript' });
    const second = await regA
      .post(`/api/v1/document-requests/${again.body.id}/review`)
      .send({ decision: 'approve', documentId: transcript.id });
    expect(second.status).toBe(201);
  });

  it('l’étudiant ne voit que ses propres documents', async () => {
    const list = await studentA.get('/api/v1/documents');
    expect(list.status).toBe(200);
    expect(list.body.data.every((d: { studentId: string }) => d.studentId === ids.awa)).toBe(true);
    expect((await studentA.get(`/api/v1/documents/${ids.revoked}`)).status).toBe(404);
  });
});

describe('cartes d’étudiant', () => {
  it('émet une carte unitaire vérifiable, valable jusqu’à la fin de l’année', async () => {
    const res = await regA.post(`/api/v1/students/${ids.awa}/card`);
    expect(res.status).toBe(201);
    expect(res.body.templateKey).toBe('students.card');
    expect(res.body.validUntil).toBe('2027-07-31');
  });

  it('génère les cartes d’une classe : une carte émise par étudiant actif, A6 recto verso', async () => {
    const res = await regA
      .post('/api/v1/cards/batch')
      .send({ classId: ids.class })
      .buffer()
      .parse(binary);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['x-cards-count']).toBe('2');
    // Deux cartes = quatre pages A6 (105 × 148 mm, environ 298 × 420 points) : recto puis verso.
    const pdf = (res.body as Buffer).toString('latin1');
    expect(pdf.match(/\/Type\s*\/Page[^s]/g)).toHaveLength(4);
    const boxes = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)];
    expect(boxes).toHaveLength(4);
    for (const [, w, h] of boxes) {
      expect(Math.abs(Number(w) - 297.6)).toBeLessThan(1);
      expect(Math.abs(Number(h) - 419.5)).toBeLessThan(1);
    }
    const cards = await fx.owner.generatedDocument.findMany({
      where: { institutionId: A.id, templateKey: 'students.card', batchId: { not: null } },
    });
    expect(cards).toHaveLength(2);
    expect(new Set(cards.map((c) => c.batchId)).size).toBe(1);
  });

  it('suit l’année de la classe choisie : année passée, inscriptions terminées (promotion importée)', async () => {
    const year = await dgA
      .post('/api/v1/academic-years')
      .send({ name: '2022-2023', startDate: '2022-10-01', endDate: '2023-07-31' });
    expect(year.status).toBe(201);
    const klass = await dgA.post('/api/v1/classes').send({
      academicYearId: year.body.id,
      programId: ids.program,
      levelId: ids.level,
      code: 'SI-L1-22',
      name: 'SI L1 2022',
    });
    expect(klass.status).toBe(201);
    const classId = klass.body.id as string;
    // Personne dans la classe : ni lot, ni carte seule.
    expect((await regA.post('/api/v1/cards/batch').send({ classId })).body.error.code).toBe(
      'EMPTY_CLASS',
    );
    const refused = await regA.post(`/api/v1/students/${ids.awa}/card`).send({ classId });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('NOT_ENROLLED');

    const current = await fx.owner.studentEnrollment.findFirstOrThrow({
      where: { studentId: ids.awa, academicYearId: ids.year },
    });
    await fx.owner.studentEnrollment.create({
      data: {
        institutionId: A.id,
        studentId: ids.awa,
        academicYearId: year.body.id,
        programId: ids.program,
        levelId: ids.level,
        classId,
        campusId: current.campusId,
        type: 'first',
        status: 'completed',
        enrolledOn: new Date('2022-10-01'),
      },
    });
    const batch = await regA.post('/api/v1/cards/batch').send({ classId }).buffer().parse(binary);
    expect(batch.status).toBe(200);
    expect(batch.headers['x-cards-count']).toBe('1');
    const single = await regA.post(`/api/v1/students/${ids.awa}/card`).send({ classId });
    expect(single.status).toBe(201);
    expect(single.body.validUntil).toBe('2023-07-31');
    const row = await fx.owner.generatedDocument.findUniqueOrThrow({
      where: { id: single.body.id },
    });
    expect(row.data).toMatchObject({
      enrollment: { academicYear: '2022-2023', className: 'SI L1 2022' },
    });
    // Classe d'un autre établissement : introuvable.
    expect((await dgB.post('/api/v1/cards/batch').send({ classId })).status).toBe(404);
  });
});

describe('isolation et permissions', () => {
  it('un autre établissement ne voit ni ne révoque les documents (404)', async () => {
    expect((await dgB.get(`/api/v1/documents/${ids.cert}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/documents/${ids.cert}/file`)).status).toBe(404);
    expect(
      (await dgB.post(`/api/v1/documents/${ids.cert}/revoke`).send({ reason: 'x' })).status,
    ).toBe(404);
    expect((await dgB.get('/api/v1/documents')).body.meta.total).toBe(0);
    expect((await issue(dgB, ids.awa, 'students.school_certificate')).status).toBe(404);
  });

  it('un rôle non autorisé reçoit un refus (403)', async () => {
    expect((await issue(teacherA, ids.awa, 'students.school_certificate')).status).toBe(403);
    expect((await teacherA.get('/api/v1/document-templates')).status).toBe(403);
    expect((await teacherA.post('/api/v1/cards/batch').send({ classId: ids.class })).status).toBe(
      403,
    );
    expect(
      (await studentA.post(`/api/v1/documents/${ids.cert}/revoke`).send({ reason: 'x' })).status,
    ).toBe(403);
  });
});
