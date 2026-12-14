/**
 * Import d'une promotion (docs/modules/24-import-promotions.md), sur PostgreSQL : analyse d'un classeur envoyé à l'API
 * avec la règle de l'établissement, refus d'un fichier invalide, isolation entre établissements et permission.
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
import { PROMOTION, RULE, sheet } from './history-import.fixture';

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
let dgA: Agent;
let deA: Agent;
let registrarA: Agent;
let dgB: Agent;
let ruleA: string;
let file: Buffer;

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

beforeAll(async () => {
  app = await createTestApp(env, mail);
  const A = await fx.institution('HistA');
  const B = await fx.institution('HistB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('hi-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  deA = await signIn(
    app,
    fx,
    await fx.user('hi-dea', { ...role(A, 'academic_director'), mfa: true }),
  );
  registrarA = await signIn(app, fx, await fx.user('hi-sca', role(A, 'registrar')));
  dgB = await signIn(
    app,
    fx,
    await fx.user('hi-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  const rule = await dgA
    .post('/api/v1/grading-rules')
    .send({ scope: 'institution', name: 'Règle IUP', config: RULE });
  expect(rule.status).toBe(201);
  ruleA = rule.body.id;

  const workbook = new ExcelJS.Workbook();
  const data = sheet(PROMOTION);
  const ws = workbook.addWorksheet(data.name);
  for (const row of data.rows) ws.addRow(row);
  workbook.addWorksheet('Diplome').addRow(['N°', 'Matricule']);
  file = Buffer.from(await workbook.xlsx.writeBuffer());
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe("import d'une promotion : analyse", () => {
  it('analyse le classeur avec la règle de l’établissement, sans rien enregistrer', async () => {
    const res = await deA
      .post('/api/v1/history-imports/analyze')
      .field('gradingRuleId', ruleA)
      .attach('file', file, 'promotion.xlsx');
    expect(res.status).toBe(200);
    expect(res.body.sheets.map((s: { name: string }) => s.name)).toEqual([
      'Relevés_notes S1',
      'Diplome',
    ]);
    expect(res.body.mapping.semesters).toEqual([
      { sheet: 'Relevés_notes S1', year: 1, semester: 1 },
    ]);
    expect(res.body.semesters[0].units.map((u: { coefficient: number }) => u.coefficient)).toEqual([
      2, 1,
    ]);
    expect(res.body.students).toHaveLength(PROMOTION.length);
    expect(res.body.comparison).toMatchObject({
      ruleName: 'Règle IUP',
      units: { checked: 14, equal: 14 },
      semesters: { checked: 7, equal: 7 },
    });
  });

  it('applique une correspondance modifiée à l’écran', async () => {
    const first = await dgA.post('/api/v1/history-imports/analyze').attach('file', file, 'p.xlsx');
    const mapping = { ...first.body.mapping, absentText: 'ABS' };
    const res = await dgA
      .post('/api/v1/history-imports/analyze')
      .field('mapping', JSON.stringify(mapping))
      .attach('file', file, 'p.xlsx');
    expect(res.status).toBe(200);
    expect(res.body.mapping.absentText).toBe('ABS');
    expect(res.body.comparison).toBeNull();

    const invalid = await dgA
      .post('/api/v1/history-imports/analyze')
      .field('mapping', JSON.stringify({ ...mapping, semesters: [] }))
      .attach('file', file, 'p.xlsx');
    expect(invalid.status).toBe(400);
  });

  it('refuse un fichier qui n’est pas un classeur Excel', async () => {
    const res = await dgA
      .post('/api/v1/history-imports/analyze')
      .attach('file', Buffer.from('a;b\n1;2\n'), 'x.csv');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IMPORT_FILE_INVALID');
  });

  it("n'utilise jamais la règle d'un autre établissement (404) et refuse un rôle non autorisé (403)", async () => {
    const other = await dgB
      .post('/api/v1/history-imports/analyze')
      .field('gradingRuleId', ruleA)
      .attach('file', file, 'p.xlsx');
    expect(other.status).toBe(404);
    const denied = await registrarA
      .post('/api/v1/history-imports/analyze')
      .attach('file', file, 'p.xlsx');
    expect(denied.status).toBe(403);
  });
});
