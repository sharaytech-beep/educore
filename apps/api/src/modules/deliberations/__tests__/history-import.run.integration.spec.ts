/**
 * Import d'une promotion, étape 2 (docs/modules/24-import-promotions.md), sur PostgreSQL : classe et maquette,
 * étudiants (matricules du fichier), notes validées, délibérations calculées par le moteur et validées, clôture ;
 * sans facture ni notification, rejouable sans doublon, isolation entre établissements et permission.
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
import { DomainEventsService } from '../../../core/events/domain-events.service';
import { PROMOTION, RULE, sheet } from './history-import.fixture';

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
let A: Inst;
let dgA: Agent;
let registrarA: Agent;
let dgB: Agent;
let file: Buffer;
let mapping: unknown;
let setup: Record<string, unknown>;
const ids: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

/** Semestre 2 : mêmes étudiants, autres notes, sans rattrapage. */
const SECOND = PROMOTION.map((s) => ({ a1: s.b1, a2: s.a1, es1: s.es2, b1: s.a2, es2: s.es1 }));

/** Moyenne de semestre attendue (formule de l'onglet d'essai). */
function semesterAverage(s: (typeof PROMOTION)[number]): number {
  const ef1 = (2 * s.a1 + s.a2) / 3;
  const m1 =
    'retake' in s && s.retake !== undefined ? Math.min(s.retake, 10) : 0.4 * ef1 + 0.6 * s.es1;
  const m2 = 0.4 * s.b1 + 0.6 * s.es2;
  return (2 * m1 + m2) / 3;
}

async function drain(): Promise<void> {
  for (let k = 0; k < 50; k += 1) {
    await app.get(DomainEventsService).drain();
    const pending = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, processedAt: null, nextAttemptAt: { lte: new Date() } },
    });
    if (pending === 0) return;
  }
}

type SnapshotUnit = {
  id: string;
  code: string;
  name: string;
  subjects: { lineId: string; code: string; name: string }[];
};

const run = (agent: Agent, phase: string, s = setup) =>
  agent
    .post('/api/v1/history-imports/run')
    .field('mapping', JSON.stringify(mapping))
    .field('setup', JSON.stringify(s))
    .field('year', '1')
    .field('phase', phase)
    .attach('file', file, 'promotion.xlsx');

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('HistRunA');
  const B = await fx.institution('HistRunB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('hr-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  registrarA = await signIn(app, fx, await fx.user('hr-sca', role(A, 'registrar')));
  dgB = await signIn(
    app,
    fx,
    await fx.user('hr-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );

  const current = await dgA
    .post('/api/v1/academic-years')
    .send({ name: '2026-2027', startDate: '2026-10-01', endDate: '2027-07-31' });
  await dgA.post(`/api/v1/academic-years/${current.body.id}/set-current`);
  const past = await dgA
    .post('/api/v1/academic-years')
    .send({ name: '2022-2023', startDate: '2022-10-01', endDate: '2023-07-31' });
  expect(past.status).toBe(201);
  ids.year = past.body.id;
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
  await dgA.post('/api/v1/grade-scales').send({ name: 'Sur 20', kind: 'numeric', max: 20 });
  const rule = await dgA
    .post('/api/v1/grading-rules')
    .send({ scope: 'institution', name: 'Règle IUP', config: RULE });
  expect(rule.status).toBe(201);
  ids.rule = rule.body.id;

  const workbook = new ExcelJS.Workbook();
  // Codes d'UE et de matières propres au semestre 2, comme dans le fichier de l'école.
  const s2 = sheet(SECOND);
  s2.rows[0] = s2.rows[0]!.map((h) =>
    h
      .replace(/U1/, 'U3')
      .replace(/U2/, 'U4')
      .replace(/^A(\d)$/, 'C$1')
      .replace(/^B1$/, 'D1'),
  );
  for (const [data, name] of [
    [sheet(PROMOTION), 'Relevés_notes S1'],
    [s2, 'Relevés_notes S2'],
  ] as const) {
    const ws = workbook.addWorksheet(name);
    for (const row of data.rows) ws.addRow(row);
  }
  file = Buffer.from(await workbook.xlsx.writeBuffer());

  const analysis = await dgA
    .post('/api/v1/history-imports/analyze')
    .field('gradingRuleId', ids.rule!)
    .attach('file', file, 'promotion.xlsx');
  expect(analysis.status).toBe(200);
  mapping = analysis.body.mapping;
  setup = {
    programId: ids.program,
    gradingRuleId: ids.rule,
    juryPresident: 'Pr Awa Diop',
    years: [
      {
        year: 1,
        academicYearId: ids.year,
        levelId: ids.level,
        classCode: 'LSIO1-2223',
        className: 'LSIO 1 (2022-2023)',
      },
    ],
  };
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe("import d'une promotion : enregistrement", () => {
  it('refuse un rôle non autorisé (403)', async () => {
    const res = await run(registrarA, 'structure');
    expect(res.status).toBe(403);
  });

  it("ne voit pas les références d'un autre établissement (404)", async () => {
    const res = await run(dgB, 'structure');
    expect(res.status).toBe(404);
  });

  it('crée la classe et la maquette, puis la retrouve sans doublon', async () => {
    const res = await run(dgA, 'structure');
    expect(res.status).toBe(200);
    expect(res.body.blocked).toBe(false);
    expect(res.body.summary).toContain('créée');
    const again = await run(dgA, 'structure');
    expect(again.status).toBe(200);
    expect(again.body.summary).toContain('retrouvée');
    expect(again.body.summary).toContain('0 UE et 0 matières');
    const units = await fx.owner.teachingUnit.findMany({
      where: { institutionId: A.id },
      select: { code: true, credits: true },
      orderBy: { code: 'asc' },
    });
    expect(units).toHaveLength(4);
  });

  it('inscrit les étudiants avec les matricules du fichier, sans facture', async () => {
    const res = await run(dgA, 'students');
    expect(res.status).toBe(200);
    expect(res.body.warnings).toEqual([]);
    const students = await fx.owner.student.findMany({
      where: { institutionId: A.id },
      select: { matricule: true, birthPlace: true, status: true },
      orderBy: { matricule: 'asc' },
    });
    expect(students.map((s) => s.matricule)).toEqual(
      PROMOTION.map((_, i) => `M${String(i + 1).padStart(3, '0')}`),
    );
    expect(students[0]).toMatchObject({ birthPlace: 'DAKAR', status: 'active' });
    expect(await fx.owner.invoice.count({ where: { institutionId: A.id } })).toBe(0);
    const again = await run(dgA, 'students');
    expect(again.body.summary).toContain('0 dossiers créés, 0 inscriptions');
  });

  it('enregistre les notes validées et verrouillées, une seule fois', async () => {
    const res = await run(dgA, 'grades');
    expect(res.status).toBe(200);
    expect(res.body.warnings).toEqual([]);
    const open = await fx.owner.assessment.count({
      where: { institutionId: A.id, status: { not: 'validated' } },
    });
    expect(open).toBe(0);
    const again = await run(dgA, 'grades');
    expect(again.body.summary).toContain('déjà importées');
  });

  it('valide les délibérations, avec les moyennes du fichier', async () => {
    const res = await run(dgA, 'deliberations');
    expect(res.status).toBe(200);
    expect(res.body.warnings).toEqual([]);
    expect(res.body.blocked).toBe(false);
    const delibs = await fx.owner.deliberation.findMany({
      where: { institutionId: A.id },
      select: { id: true, kind: true, periodIndex: true, status: true, session: true },
    });
    expect(delibs).toHaveLength(3);
    expect(delibs.every((d) => d.status === 'validated' && d.session === 'retake')).toBe(true);
    const s1 = delibs.find((d) => d.kind === 'period' && d.periodIndex === 1)!;
    const results = await fx.owner.deliberationResult.findMany({
      where: { deliberationId: s1.id },
      select: { average: true, student: { select: { matricule: true } } },
    });
    expect(results).toHaveLength(PROMOTION.length);
    for (const r of results) {
      const i = Number(r.student.matricule.slice(1)) - 1;
      expect(Number(r.average)).toBeCloseTo(semesterAverage(PROMOTION[i]!), 2);
    }
  });

  it("donne les notes d'un semestre d'un étudiant, comme sur son relevé, sans rien émettre", async () => {
    const s1 = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'period', periodIndex: 1 },
    });
    const result = await fx.owner.deliberationResult.findFirstOrThrow({
      where: { deliberationId: s1.id },
      select: { id: true, average: true },
    });
    const res = await dgA.get(`/api/v1/deliberation-results/${result.id}/marks`);
    expect(res.status).toBe(200);
    expect(res.body.units.length).toBeGreaterThan(0);
    expect(res.body.units[0].subjects.length).toBeGreaterThan(0);
    expect(res.body.result.finalAverage).toBe(Number(result.average).toFixed(2).replace('.', ','));
    const issued = await fx.owner.deliberationResult.findUniqueOrThrow({
      where: { id: result.id },
      select: { bulletinDocumentId: true },
    });
    expect(issued.bulletinDocumentId).toBeNull();
    expect((await dgB.get(`/api/v1/deliberation-results/${result.id}/marks`)).status).toBe(404);
  });

  it("clôt l'année et n'a envoyé aucune notification aux étudiants", async () => {
    const res = await run(dgA, 'complete');
    expect(res.status).toBe(200);
    expect(res.body.blocked).toBe(false);
    const active = await fx.owner.studentEnrollment.count({
      where: { institutionId: A.id, status: 'active' },
    });
    expect(active).toBe(0);
    expect(await fx.owner.invoice.count({ where: { institutionId: A.id } })).toBe(0);
    const students = await fx.owner.student.findMany({
      where: { institutionId: A.id },
      select: { userId: true },
    });
    expect(students.every((s) => s.userId === null)).toBe(true);
  });

  it('émet les attestations choisies, classées et numérotées par la moyenne de cursus', async () => {
    const year = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'year' },
      select: { id: true },
    });
    expect((await registrarA.get(`/api/v1/deliberations/${year.id}/attestations`)).status).toBe(
      403,
    );
    const list = await dgA.get(`/api/v1/deliberations/${year.id}/attestations`);
    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({ expectedPeriods: 2, suggestedPrefix: 'AA2223LSIO_A' });
    const rows = list.body.rows as {
      resultId: string;
      matricule: string;
      rank: number;
      average: number;
      complete: boolean;
      number: string | null;
    }[];
    expect(rows.length).toBeGreaterThan(1);
    // Moyenne de cursus = moyenne des deux semestres, classement décroissant.
    const semesters = await fx.owner.deliberationResult.findMany({
      where: {
        institutionId: A.id,
        student: { matricule: rows[0]!.matricule },
        deliberation: { kind: 'period' },
      },
      select: { average: true },
    });
    const mean = semesters.reduce((t, x) => t + Number(x.average), 0) / semesters.length;
    expect(rows[0]).toMatchObject({ rank: 1, complete: true, number: null });
    expect(rows[0]!.average).toBeCloseTo(mean, 2);
    expect(rows.every((r, i) => i === 0 || rows[i - 1]!.average >= r.average)).toBe(true);
    expect(rows.some((r) => r.matricule === 'M006')).toBe(false);

    // Tableau de bord : les admis du dernier niveau comptent parmi les étudiants formés.
    const board = await dgA.get('/api/v1/dashboard?refresh=true');
    const trained = board.body.widgets.find((w: { code: string }) => w.code === 'results.trained');
    expect(trained.result.value).toBe(rows.length);

    const chosen = [rows[1]!, rows[0]!];
    const issued = await dgA
      .post(`/api/v1/deliberations/${year.id}/attestations`)
      .send({ resultIds: chosen.map((r) => r.resultId), prefix: 'AA2223LSIO_A' });
    expect(issued.status).toBe(200);
    expect(issued.headers['content-type']).toContain('application/pdf');
    expect(issued.headers['x-documents-count']).toBe('2');
    const after = await dgA.get(`/api/v1/deliberations/${year.id}/attestations`);
    const numbers = (after.body.rows as typeof rows).slice(0, 3).map((r) => r.number);
    expect(numbers).toEqual(['AA2223LSIO_A001', 'AA2223LSIO_A002', null]);

    // Réémission : l'attestation déjà émise garde son numéro, quel que soit le préfixe.
    const again = await dgA
      .post(`/api/v1/deliberations/${year.id}/attestations`)
      .send({ resultIds: [rows[0]!.resultId], prefix: 'AUTRE_' });
    expect(again.status).toBe(200);
    const kept = await dgA.get(`/api/v1/deliberations/${year.id}/attestations`);
    expect(kept.body.rows[0].number).toBe('AA2223LSIO_A001');

    const invalid = await dgA
      .post(`/api/v1/deliberations/${year.id}/attestations`)
      .send({ resultIds: [rows[2]!.resultId], prefix: 'AA 2223' });
    expect(invalid.status).toBe(400);
  });

  it('émet les diplômes du dernier niveau, numérotés à part, en A4 paysage', async () => {
    const year = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'year' },
      select: { id: true, classId: true },
    });
    const klass = await fx.owner.academicClass.findUniqueOrThrow({
      where: { id: year.classId },
      select: { programId: true },
    });
    const period = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'period' },
      select: { id: true },
    });
    expect((await registrarA.get(`/api/v1/deliberations/${year.id}/diplomas`)).status).toBe(403);
    expect((await dgB.get(`/api/v1/deliberations/${year.id}/diplomas`)).status).toBe(404);
    const notYear = await dgA.get(`/api/v1/deliberations/${period.id}/diplomas`);
    expect(notYear.status).toBe(409);
    expect(notYear.body.error.code).toBe('NOT_YEAR');

    const list = await dgA.get(`/api/v1/deliberations/${year.id}/diplomas`);
    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({
      kind: 'diploma',
      finalLevel: true,
      suggestedPrefix: 'AA2223LSIO_D',
    });
    const rows = list.body.rows as { resultId: string; rank: number; number: string | null }[];
    // Le numéro d'attestation déjà émis ne vaut pas pour le diplôme.
    expect(rows[0]).toMatchObject({ rank: 1, number: null });

    const issued = await dgA
      .post(`/api/v1/deliberations/${year.id}/diplomas`)
      .send({ resultIds: [rows[0]!.resultId], prefix: 'AA2223LSIO_D' });
    expect(issued.status).toBe(200);
    expect(issued.headers['content-type']).toContain('application/pdf');
    expect(issued.headers['x-documents-count']).toBe('1');
    const result = await fx.owner.deliberationResult.findUniqueOrThrow({
      where: { id: rows[0]!.resultId },
      select: { diplomaDocumentId: true, attestationDocumentId: true },
    });
    const doc = await fx.owner.generatedDocument.findUniqueOrThrow({
      where: { id: result.diplomaDocumentId! },
      select: { number: true, templateKey: true },
    });
    expect(doc).toEqual({ number: 'AA2223LSIO_D001', templateKey: 'deliberations.diploma' });
    expect(result.attestationDocumentId).not.toBe(result.diplomaDocumentId);

    // Un niveau supérieur dans la formation : la classe n'est plus au dernier niveau.
    const higher = await fx.owner.level.create({
      data: {
        institutionId: A.id,
        programId: klass.programId,
        code: 'L9',
        name: 'Niveau supérieur',
        rank: 9,
      },
    });
    try {
      const refused = await dgA.get(`/api/v1/deliberations/${year.id}/diplomas`);
      expect(refused.status).toBe(409);
      expect(refused.body.error.code).toBe('NOT_FINAL_LEVEL');
      const attestations = await dgA.get(`/api/v1/deliberations/${year.id}/attestations`);
      expect(attestations.body.finalLevel).toBe(false);
    } finally {
      await fx.owner.level.update({ where: { id: higher.id }, data: { deletedAt: new Date() } });
    }
  });

  it('exporte le classeur de la promotion au format de l’établissement', async () => {
    const year = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'year' },
      select: { id: true },
    });
    const period = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'period' },
      select: { id: true },
    });
    const path = `/api/v1/deliberations/${year.id}/promotion-export`;
    expect((await registrarA.get(path)).status).toBe(403);
    expect((await dgB.get(path)).status).toBe(404);
    const notYear = await dgA.get(`/api/v1/deliberations/${period.id}/promotion-export`);
    expect(notYear.status).toBe(409);

    const download = async () => {
      const res = await dgA.get(path).responseType('blob');
      expect(res.status).toBe(200);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(res.body as ArrayBuffer);
      return { res, workbook };
    };
    const { res, workbook } = await download();
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.headers['content-disposition']).toContain('P2223LSIO');
    expect(workbook.worksheets.map((w) => w.name)).toEqual([
      'Relevés_notes S1',
      'Relevés_notes S2',
      'Attestation_réussite',
      'Diplome',
    ]);

    // Onglet S1 : mêmes en-têtes et mêmes valeurs que le classeur importé (colonnes communes).
    const texts = (ws: ExcelJS.Worksheet, r: number) => {
      const out: string[] = [];
      ws.getRow(r).eachCell({ includeEmpty: true }, (c, i) => (out[i - 1] = String(c.value ?? '')));
      return out;
    };
    const s1 = workbook.getWorksheet('Relevés_notes S1')!;
    const exported = texts(s1, 1);
    const source = sheet(PROMOTION).rows;
    const head = source[0]!;
    for (const h of head.filter((x) => x !== 'Titre fichier')) expect(exported).toContain(h);
    expect(exported[1]).toBe('Titre fichier');
    expect(texts(workbook.getWorksheet('Relevés_notes S2')!, 1)).toContain('ML1');
    const byMatricule = new Map<string, string[]>();
    for (let r = 2; r <= s1.rowCount; r++) {
      const row = texts(s1, r);
      byMatricule.set(row[exported.indexOf('Matricule')]!, row);
    }
    expect(byMatricule.size).toBe(PROMOTION.length);
    for (const row of source.slice(1)) {
      const mine = byMatricule.get(String(row[head.indexOf('Matricule')]))!;
      for (const h of [
        'A1',
        'A2',
        'EF20U1',
        'ES20U1',
        'PS20U1',
        'UEU1M',
        'UEU1C',
        'UEU1D',
        'MS1',
      ]) {
        expect(mine[exported.indexOf(h)]).toBe(String(row[head.indexOf(h)]));
      }
    }
    expect(texts(s1, 2)[1]).toMatch(/^AA2223Relevé de notes LSIO11 \S+/);

    // Attestations : admis classés par moyenne de cursus, numéro émis.
    const attestations = workbook.getWorksheet('Attestation_réussite')!;
    expect(texts(attestations, 1)).toContain('N°Attestation');
    expect(texts(attestations, 2)[4]).toBe('AA2223LSIO_A001');
    expect(texts(attestations, 2)[1]).toContain('P2223Attestation de réussite AA2223LSIO_A001');

    // Format réglé par l'établissement.
    const format = await dgA.get('/api/v1/deliberation-settings/promotion-export');
    expect(format.status).toBe(200);
    const custom = {
      ...format.body,
      semesters: { ...format.body.semesters, sheet: 'S{semester}' },
    };
    expect(
      (await registrarA.put('/api/v1/deliberation-settings/promotion-export').send(custom)).status,
    ).toBe(403);
    const invalid = await dgA
      .put('/api/v1/deliberation-settings/promotion-export')
      .send({ ...custom, semesters: { ...custom.semesters, identity: [] } });
    expect(invalid.status).toBe(400);
    const saved = await dgA.put('/api/v1/deliberation-settings/promotion-export').send(custom);
    expect(saved.status).toBe(200);
    const again = await download();
    expect(again.workbook.worksheets[0]!.name).toBe('S1');
  });

  it('« Refaire » : relevés et attestations révoqués, puis refaits avec le même numéro (D-103)', async () => {
    const year = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'year' },
      select: { id: true },
    });
    const period = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'period' },
      select: { id: true },
    });
    const reason = 'Signature et intitulés corrigés';
    const prof = await signIn(app, fx, await fx.user('hr-prof', role(A, 'teacher')));
    expect(
      (
        await prof
          .post(`/api/v1/deliberations/${year.id}/documents-revoke`)
          .send({ kind: 'attestation', reason })
      ).status,
    ).toBe(403);
    expect(
      (
        await dgB
          .post(`/api/v1/deliberations/${year.id}/documents-revoke`)
          .send({ kind: 'attestation', reason })
      ).status,
    ).toBe(404);
    expect(
      (
        await dgA
          .post(`/api/v1/deliberations/${year.id}/documents-revoke`)
          .send({ kind: 'attestation' })
      ).status,
    ).toBe(400);
    const wrong = await dgA
      .post(`/api/v1/deliberations/${year.id}/documents-revoke`)
      .send({ kind: 'bulletin', reason });
    expect(wrong.status).toBe(409);

    // Attestations : révoquées, le numéro reste affiché comme numéro repris, puis réémis à l'identique.
    const before = (await dgA.get(`/api/v1/deliberations/${year.id}/attestations`)).body.rows as {
      resultId: string;
      number: string | null;
      previousNumber: string | null;
    }[];
    const issuedBefore = before.filter((r) => r.number);
    expect(issuedBefore.length).toBe(2);
    const revoked = await dgA
      .post(`/api/v1/deliberations/${year.id}/documents-revoke`)
      .send({ kind: 'attestation', reason });
    expect(revoked.status).toBe(200);
    expect(revoked.body).toEqual({ revoked: 2 });
    const pending = (await dgA.get(`/api/v1/deliberations/${year.id}/attestations`)).body
      .rows as typeof before;
    for (const r of issuedBefore) {
      expect(pending.find((x) => x.resultId === r.resultId)).toMatchObject({
        number: null,
        previousNumber: r.number,
      });
    }
    const redone = await dgA
      .post(`/api/v1/deliberations/${year.id}/attestations`)
      .send({ resultIds: issuedBefore.map((r) => r.resultId), prefix: 'AUTRE_' });
    expect(redone.status).toBe(200);
    const after = (await dgA.get(`/api/v1/deliberations/${year.id}/attestations`)).body
      .rows as typeof before;
    for (const r of issuedBefore) {
      expect(after.find((x) => x.resultId === r.resultId)).toMatchObject({
        number: r.number,
        previousNumber: null,
      });
    }
    // L'ancien document reste au registre, révoqué avec le motif ; un seul document valide par numéro.
    const docs = await fx.owner.generatedDocument.findMany({
      where: { institutionId: A.id, number: issuedBefore[0]!.number! },
      select: { revokedAt: true, revokeReason: true },
    });
    expect(docs).toHaveLength(2);
    expect(docs.filter((d) => d.revokedAt === null)).toHaveLength(1);
    expect(docs.find((d) => d.revokedAt)?.revokeReason).toBe(reason);

    // Relevé du semestre : refait avec son numéro.
    const result = await fx.owner.deliberationResult.findFirstOrThrow({
      where: { deliberationId: period.id },
      select: { id: true },
    });
    const first = await dgA.post(`/api/v1/deliberation-results/${result.id}/documents/bulletin`);
    expect(first.status).toBe(200);
    const bulletin = await dgA
      .post(`/api/v1/deliberations/${period.id}/documents-revoke`)
      .send({ kind: 'bulletin', reason });
    expect(bulletin.body.revoked).toBeGreaterThanOrEqual(1);
    const second = await dgA.post(`/api/v1/deliberation-results/${result.id}/documents/bulletin`);
    expect(second.body.id).not.toBe(first.body.id);
    expect(second.body.number).toBe(first.body.number);
    expect(second.body.revokedAt).toBeNull();
  });

  it('intitulés corrigés par fichier : repris par les délibérations validées et les relevés refaits (D-102, D-104)', async () => {
    const period = await fx.owner.deliberation.findFirstOrThrow({
      where: { institutionId: A.id, kind: 'period' },
      select: { id: true, stats: true },
    });
    const units = (
      period.stats as unknown as { structure: { units: SnapshotUnit[] }[] }
    ).structure.flatMap((p) => p.units);
    expect(units.length).toBeGreaterThan(0);
    const locked = await fx.owner.deliberationResult.findMany({
      where: { institutionId: A.id, lockedAt: { not: null } },
      select: { id: true, average: true, decision: true, details: true },
    });
    expect(locked.length).toBeGreaterThan(0);
    expect(
      locked.some((r) => Object.keys((r.details as { unitCodes?: object }).unitCodes ?? {}).length),
    ).toBe(true);

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Intitulés');
    ws.addRow(['Code', 'Intitulé', 'Nouveau code']);
    for (const u of units) {
      ws.addRow([u.code, `Unité ${u.code}`, `UE${u.code}`]);
      for (const s of u.subjects) ws.addRow([s.code, `Matière ${s.code}`, '']);
    }
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const applied = await dgA
      .post(`/api/v1/programs/${ids.program}/labels`)
      .field('apply', 'true')
      .attach('file', buffer, 'intitules.xlsx');
    expect(applied.status).toBe(200);
    await drain();

    const event = await fx.owner.domainEvent.findFirstOrThrow({
      where: { institutionId: A.id, type: 'academics.labels_renamed' },
      orderBy: { occurredAt: 'desc' },
    });
    expect(event.lastError).toBeNull();
    expect(event.processedAt).not.toBeNull();

    // Structure figée de la délibération validée : nouveaux intitulés et codes.
    const after = await fx.owner.deliberation.findUniqueOrThrow({
      where: { id: period.id },
      select: { stats: true },
    });
    const renamed = (
      after.stats as unknown as { structure: { units: SnapshotUnit[] }[] }
    ).structure.flatMap((p) => p.units);
    for (const u of units) {
      const r = renamed.find((x) => x.id === u.id)!;
      expect(r).toMatchObject({ code: `UE${u.code}`, name: `Unité ${u.code}` });
      for (const s of u.subjects) {
        expect(r.subjects.find((x) => x.lineId === s.lineId)?.name).toBe(`Matière ${s.code}`);
      }
    }

    // Résultats : toujours verrouillés, notes et décisions identiques, codes d'UE recopiés.
    const now = await fx.owner.deliberationResult.findMany({
      where: { id: { in: locked.map((r) => r.id) } },
      select: { id: true, average: true, decision: true, lockedAt: true, details: true },
    });
    let copied = 0;
    for (const r of now) {
      const old = locked.find((x) => x.id === r.id)!;
      expect(r.lockedAt).not.toBeNull();
      expect(String(r.average)).toBe(String(old.average));
      expect(r.decision).toBe(old.decision);
      const codes = (r.details as { unitCodes?: Record<string, string> }).unitCodes ?? {};
      for (const u of units) {
        if (codes[u.id] === undefined) continue;
        expect(codes[u.id]).toBe(`UE${u.code}`);
        copied += 1;
      }
    }
    expect(copied).toBeGreaterThan(0);

    // Le verrou ne laisse passer que les codes d'UE : toute autre modification reste refusée.
    await expect(
      fx.owner.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('educore.deliberation_relabel', 'on', true)`;
        await tx.deliberationResult.update({
          where: { id: locked[0]!.id },
          data: {
            details: { ...(locked[0]!.details as object), unitCodes: {}, extra: 1 },
          },
        });
      }),
    ).rejects.toThrow(/verrouillé/);

    // Relevé refait : il porte les nouveaux intitulés.
    const result = await fx.owner.deliberationResult.findFirstOrThrow({
      where: { deliberationId: period.id },
      select: { id: true },
    });
    await dgA
      .post(`/api/v1/deliberations/${period.id}/documents-revoke`)
      .send({ kind: 'bulletin', reason: 'Intitulés corrigés' });
    const redone = await dgA.post(`/api/v1/deliberation-results/${result.id}/documents/bulletin`);
    expect(redone.status).toBe(200);
  });
});
