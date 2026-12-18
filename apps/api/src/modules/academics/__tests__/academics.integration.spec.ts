/**
 * Tests d'intégration du module 04 (prompt 04, « Tests ») sur PostgreSQL : structure paramétrable, maquettes
 * versionnées par année (dupliquer puis modifier 2027 ne change pas 2026), année clôturée en lecture seule, règles
 * de calcul versionnées et immuables, simulateur, isolation entre établissements (404), refus 403.
 */
import type { INestApplication } from '@nestjs/common';
import { GRADING_PRESETS } from '@educore/shared';
import ExcelJS from 'exceljs';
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
let dgB: Agent;
let teacherAId: string;

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

/** Identifiants créés au fil des tests (l'ordre des describe compte). */
const ids: Record<string, string> = {};

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('A');
  B = await fx.institution('B');
  const dga = await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true });
  const rega = await fx.user('rega', role(A, 'registrar'));
  const teacher = await fx.user('teachera', role(A, 'teacher'));
  const dgb = await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true });
  teacherAId = teacher.id;
  dgA = await signIn(app, fx, dga);
  regA = await signIn(app, fx, rega);
  dgB = await signIn(app, fx, dgb);

  for (const [key, name, start, end] of [
    ['y26', '2026-2027', '2026-10-01', '2027-07-31'],
    ['y27', '2027-2028', '2027-10-01', '2028-07-31'],
  ] as const) {
    const res = await dgA
      .post('/api/v1/academic-years')
      .send({ name, startDate: start, endDate: end });
    expect(res.status).toBe(201);
    ids[key] = res.body.id;
  }
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('structure : diplômes, formations, niveaux, spécialités', () => {
  it('crée un diplôme LMD et une formation avec ses niveaux, visibles dans l’arborescence', async () => {
    const degree = await dgA.post('/api/v1/degrees').send({
      code: 'LIC',
      name: 'Licence',
      cycle: 'Licence',
      system: 'lmd',
      periodKind: 'semester',
      periodsPerLevel: 2,
    });
    expect(degree.status).toBe(201);
    ids.degree = degree.body.id;

    const dup = await dgA.post('/api/v1/degrees').send({
      code: 'lic',
      name: 'Autre',
      system: 'classic',
      periodKind: 'trimester',
      periodsPerLevel: 3,
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CODE_TAKEN');

    const program = await dgA.post('/api/v1/programs').send({
      degreeId: ids.degree,
      code: 'SI',
      name: 'Soins infirmiers',
      type: 'professional',
    });
    expect(program.status).toBe(201);
    ids.program = program.body.id;

    for (const [code, rank] of [
      ['L1', 1],
      ['L2', 2],
    ] as const) {
      const level = await dgA
        .post(`/api/v1/programs/${ids.program}/levels`)
        .send({ code, name: `Licence ${rank}`, rank });
      expect(level.status).toBe(201);
      ids[code] = level.body.id;
    }
    const sameRank = await dgA
      .post(`/api/v1/programs/${ids.program}/levels`)
      .send({ code: 'L1B', name: 'Doublon', rank: 1 });
    expect(sameRank.body.error.code).toBe('LEVEL_TAKEN');

    const spec = await dgA
      .post(`/api/v1/programs/${ids.program}/specializations`)
      .send({ code: 'SF', name: 'Sage-femme' });
    expect(spec.status).toBe(201);
    ids.spec = spec.body.id;

    const tree = await dgA.get('/api/v1/academics/tree');
    expect(tree.status).toBe(200);
    const lic = tree.body.find((d: { id: string }) => d.id === ids.degree);
    expect(lic.programs[0].levels.map((l: { code: string }) => l.code)).toEqual(['L1', 'L2']);

    const detail = await dgA.get(`/api/v1/programs/${ids.program}`);
    expect(detail.body.degree.system).toBe('lmd');
    expect(detail.body.specializations).toHaveLength(1);
  });

  it('refuse d’archiver un diplôme qui a des formations actives', async () => {
    const res = await dgA.post(`/api/v1/degrees/${ids.degree}/archive`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('HAS_ACTIVE_PROGRAMS');
  });

  it('catalogue des matières : création, filtres, export Excel', async () => {
    for (const [key, code, name, coef] of [
      ['anat', 'ANAT', 'Anatomie', 3],
      ['phys', 'PHYS', 'Physiologie', 2],
    ] as const) {
      const res = await dgA.post('/api/v1/subjects').send({
        code,
        name,
        courseTypes: ['lecture', 'tutorial'],
        defaultHours: 40,
        defaultCoefficient: coef,
        defaultCredits: 3,
      });
      expect(res.status).toBe(201);
      ids[key] = res.body.id;
    }
    const list = await dgA.get('/api/v1/subjects?q=anat');
    expect(list.body.data.map((s: { code: string }) => s.code)).toEqual(['ANAT']);

    const file = await dgA
      .get('/api/v1/subjects/export')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(file.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.body as ArrayBuffer);
    expect(wb.worksheets[0]!.getRow(1).getCell(2).value).toBe('Intitulé');
    expect(wb.worksheets[0]!.rowCount).toBeGreaterThanOrEqual(3);
  });
});

describe('maquettes versionnées par année', () => {
  it('construit la maquette 2026 : UE par semestre, matières reprises du catalogue', async () => {
    const cur = await dgA
      .post('/api/v1/curricula')
      .send({ programId: ids.program, academicYearId: ids.y26 });
    expect(cur.status).toBe(201);
    ids.cur26 = cur.body.id;

    const unit = await dgA.post(`/api/v1/curricula/${ids.cur26}/units`).send({
      levelId: ids.L1,
      periodIndex: 1,
      code: 'UE11',
      name: 'Sciences fondamentales',
      credits: 6,
    });
    expect(unit.status).toBe(201);
    ids.ue11 = unit.body.id;

    const outOfRange = await dgA.post(`/api/v1/curricula/${ids.cur26}/units`).send({
      levelId: ids.L1,
      periodIndex: 3,
      code: 'UE13',
      name: 'Hors découpage',
    });
    expect(outOfRange.status).toBe(422);
    expect(outOfRange.body.error.code).toBe('PERIOD_OUT_OF_RANGE');

    const anat = await dgA
      .post(`/api/v1/teaching-units/${ids.ue11}/subjects`)
      .send({ subjectId: ids.anat, lectureHours: 30, tutorialHours: 10 });
    expect(anat.status).toBe(201);
    expect(anat.body).toMatchObject({ code: 'ANAT', name: 'Anatomie', coefficient: 3, credits: 3 });
    expect(anat.body.totalHours).toBe(40);
    ids.line26 = anat.body.id;
    const phys = await dgA
      .post(`/api/v1/teaching-units/${ids.ue11}/subjects`)
      .send({ subjectId: ids.phys, coefficient: 1.5 });
    expect(phys.body.coefficient).toBe(1.5);

    const again = await dgA
      .post(`/api/v1/teaching-units/${ids.ue11}/subjects`)
      .send({ subjectId: ids.anat });
    expect(again.body.error.code).toBe('SUBJECT_ALREADY_IN_UNIT');

    const detail = await dgA.get(`/api/v1/curricula/${ids.cur26}`);
    expect(detail.status).toBe(200);
    expect(
      detail.body.levels.map((l: { periods: { label: string }[] }) =>
        l.periods.map((p) => p.label),
      ),
    ).toEqual([
      ['Semestre 1', 'Semestre 2'],
      ['Semestre 3', 'Semestre 4'],
    ]);
    expect(detail.body.levels[0].periods[0].units[0].subjects).toHaveLength(2);
    expect(detail.body.totalCredits).toBe(6);
  });

  it('duplique vers 2027 ; modifier 2027 ne change pas 2026', async () => {
    const copy = await dgA
      .post(`/api/v1/curricula/${ids.cur26}/duplicate`)
      .send({ academicYearId: ids.y27 });
    expect(copy.status).toBe(201);
    ids.cur27 = copy.body.id;
    expect(copy.body.copiedFromId).toBe(ids.cur26);
    const unit27 = copy.body.levels[0].periods[0].units[0];
    expect(unit27.id).not.toBe(ids.ue11);
    expect(unit27.subjects).toHaveLength(2);

    await dgA
      .patch(`/api/v1/teaching-units/${unit27.id}`)
      .send({ credits: 8, name: 'Sciences (réforme)' });
    await dgA
      .patch(`/api/v1/curriculum-subjects/${unit27.subjects[0].id}`)
      .send({ coefficient: 4 });
    // Le catalogue change aussi : les maquettes gardent leurs valeurs figées.
    await dgA.patch(`/api/v1/subjects/${ids.anat}`).send({ name: 'Anatomie humaine' });

    const before = await dgA.get(`/api/v1/curricula/${ids.cur26}`);
    const u26 = before.body.levels[0].periods[0].units[0];
    expect(u26).toMatchObject({ credits: 6, name: 'Sciences fondamentales' });
    expect(u26.subjects[0]).toMatchObject({ name: 'Anatomie', coefficient: 3 });

    const after = await dgA.get(`/api/v1/curricula/${ids.cur27}`);
    expect(after.body.levels[0].periods[0].units[0]).toMatchObject({ credits: 8 });
    expect(after.body.levels[0].periods[0].units[0].subjects[0].coefficient).toBe(4);

    const twice = await dgA
      .post(`/api/v1/curricula/${ids.cur26}/duplicate`)
      .send({ academicYearId: ids.y27 });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('CURRICULUM_EXISTS');

    const audit = await dgA.get('/api/v1/audit-logs?action=academics.curriculum.duplicated');
    expect(audit.body.data.some((e: { entityId: string }) => e.entityId === ids.cur27)).toBe(true);
  });

  it('une maquette d’une année clôturée est en lecture seule', async () => {
    expect((await dgA.post(`/api/v1/academic-years/${ids.y26}/open`)).status).toBe(200);
    expect((await dgA.post(`/api/v1/academic-years/${ids.y26}/close`)).status).toBe(200);

    const cur = await dgA.get(`/api/v1/curricula/${ids.cur26}`);
    expect(cur.body.readOnly).toBe(true);
    const edit = await dgA.patch(`/api/v1/teaching-units/${ids.ue11}`).send({ credits: 1 });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('ACADEMIC_YEAR_CLOSED');
    const remove = await dgA.delete(`/api/v1/curriculum-subjects/${ids.line26}`);
    expect(remove.body.error.code).toBe('ACADEMIC_YEAR_CLOSED');
    const create = await dgA
      .post('/api/v1/curricula')
      .send({ programId: ids.program, academicYearId: ids.y26, specializationId: ids.spec });
    expect(create.body.error.code).toBe('ACADEMIC_YEAR_CLOSED');
  });

  it('réduire le découpage d’un diplôme utilisé par des maquettes est refusé', async () => {
    await dgA.post(`/api/v1/curricula/${ids.cur27}/units`).send({
      levelId: ids.L1,
      periodIndex: 2,
      code: 'UE12',
      name: 'Soins',
      credits: 4,
    });
    const res = await dgA.patch(`/api/v1/degrees/${ids.degree}`).send({ periodsPerLevel: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIODS_IN_USE');
  });

  it('intitulés de la formation : fichier à compléter, aperçu, puis toutes les années, même clôturées (D-102)', async () => {
    const template = await dgA
      .get(`/api/v1/programs/${ids.program}/labels`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(template.status).toBe(200);
    const read = new ExcelJS.Workbook();
    await read.xlsx.load(template.body as ArrayBuffer);
    const codes = read.worksheets[0]!.getColumn(5).values.slice(2);
    expect(codes).toEqual(expect.arrayContaining(['UE11', 'ANAT', 'UE12']));

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Intitulés');
    ws.addRow(['Type', 'Code', 'Intitulé']);
    ws.addRow(['UE', 'UE11', 'Sciences de base']);
    ws.addRow(['Matière', 'ANAT', 'Anatomie générale']);
    ws.addRow(['UE', 'ZZ99', 'Inconnue']);
    const file = Buffer.from(await wb.xlsx.writeBuffer());

    const preview = await dgA
      .post(`/api/v1/programs/${ids.program}/labels`)
      .attach('file', file, 'intitules.xlsx');
    expect(preview.status).toBe(200);
    expect(preview.body.applied).toBe(false);
    expect(preview.body.unknownCodes).toEqual(['ZZ99']);
    const ue = preview.body.changes.filter((c: { code: string }) => c.code === 'UE11');
    expect(ue.reduce((n: number, c: { occurrences: number }) => n + c.occurrences, 0)).toBe(2);
    // L'aperçu n'enregistre rien.
    let u26 = (await dgA.get(`/api/v1/curricula/${ids.cur26}`)).body.levels[0].periods[0].units[0];
    expect(u26.name).toBe('Sciences fondamentales');

    const applied = await dgA
      .post(`/api/v1/programs/${ids.program}/labels`)
      .field('apply', 'true')
      .attach('file', file, 'intitules.xlsx');
    expect(applied.status).toBe(200);
    expect(applied.body.applied).toBe(true);
    // Fiche du catalogue déjà nommée par l'établissement : inchangée.
    expect(applied.body.catalogueRenamed).toBe(0);

    u26 = (await dgA.get(`/api/v1/curricula/${ids.cur26}`)).body.levels[0].periods[0].units[0];
    expect(u26).toMatchObject({ name: 'Sciences de base', credits: 6 });
    expect(u26.subjects.find((s: { code: string }) => s.code === 'ANAT').name).toBe(
      'Anatomie générale',
    );
    const u27 = (await dgA.get(`/api/v1/curricula/${ids.cur27}`)).body.levels[0].periods[0]
      .units[0];
    expect(u27).toMatchObject({ name: 'Sciences de base', credits: 8 });
    expect((await dgA.get(`/api/v1/subjects/${ids.anat}`)).body.name).toBe('Anatomie humaine');

    const audit = await dgA.get('/api/v1/audit-logs?action=academics.curriculum.labels_imported');
    expect(audit.body.data.some((e: { entityId: string }) => e.entityId === ids.program)).toBe(
      true,
    );

    // Isolation (404) et permission (403).
    const other = await dgB
      .post(`/api/v1/programs/${ids.program}/labels`)
      .attach('file', file, 'intitules.xlsx');
    expect(other.status).toBe(404);
    expect((await dgB.get(`/api/v1/programs/${ids.program}/labels`)).status).toBe(404);
    const denied = await regA
      .post(`/api/v1/programs/${ids.program}/labels`)
      .attach('file', file, 'intitules.xlsx');
    expect(denied.status).toBe(403);
  });
});

describe('classes et portée « classe » des rôles', () => {
  it('crée une classe cohérente et refuse un niveau d’une autre formation', async () => {
    const other = await dgA.post('/api/v1/programs').send({
      degreeId: ids.degree,
      code: 'KINE',
      name: 'Kinésithérapie',
      type: 'professional',
    });
    const level = await dgA
      .post(`/api/v1/programs/${other.body.id}/levels`)
      .send({ code: 'K1', name: 'Kiné 1', rank: 1 });
    const wrong = await dgA.post('/api/v1/classes').send({
      academicYearId: ids.y27,
      programId: ids.program,
      levelId: level.body.id,
      code: 'X',
      name: 'Incohérente',
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe('INCONSISTENT_STRUCTURE');

    const cls = await dgA.post('/api/v1/classes').send({
      academicYearId: ids.y27,
      programId: ids.program,
      levelId: ids.L1,
      code: 'SI-L1-A',
      name: 'Soins infirmiers L1 groupe A',
      capacity: 40,
    });
    expect(cls.status).toBe(201);
    ids.class = cls.body.id;
    expect(cls.body).toMatchObject({ programName: 'Soins infirmiers', levelName: 'Licence 1' });

    const closed = await dgA.post('/api/v1/classes').send({
      academicYearId: ids.y26,
      programId: ids.program,
      levelId: ids.L1,
      code: 'OLD',
      name: 'Ancienne',
    });
    expect(closed.body.error.code).toBe('ACADEMIC_YEAR_CLOSED');
  });

  it('attribue un rôle limité à une classe, affichée par son nom', async () => {
    const res = await dgA
      .post(`/api/v1/users/${teacherAId}/roles`)
      .send({ roleId: A.roles.teacher, scopeType: 'class', scopeId: ids.class });
    expect(res.status).toBe(201);
    const user = await dgA.get(`/api/v1/users/${teacherAId}`);
    expect(
      user.body.roles.some(
        (r: { scopeLabel: string | null }) => r.scopeLabel === 'Soins infirmiers L1 groupe A',
      ),
    ).toBe(true);
    const missing = await dgA.post(`/api/v1/users/${teacherAId}/roles`).send({
      roleId: A.roles.registrar,
      scopeType: 'class',
      scopeId: '00000000-0000-4000-8000-000000000000',
    });
    expect(missing.status).toBe(404);
  });
});

describe('règles de calcul versionnées et simulateur', () => {
  const lmd = GRADING_PRESETS.lmd_compensation.config;

  it('versionne une règle : la version précédente est close et conservée', async () => {
    const v1 = await dgA
      .post('/api/v1/grading-rules')
      .send({ scope: 'institution', name: 'Règlement général', config: lmd });
    expect(v1.status).toBe(201);
    expect(v1.body.version).toBe(1);
    ids.ruleV1 = v1.body.id;

    const v2 = await dgA.post('/api/v1/grading-rules').send({
      scope: 'institution',
      name: 'Règlement général',
      config: { ...lmd, period: { ...lmd.period, compensationFloor: 7 } },
      changeNote: 'Plancher de compensation à 7',
    });
    expect(v2.body.version).toBe(2);
    expect(v2.body.history.map((h: { version: number }) => h.version)).toEqual([1]);
    const old = await dgA.get(`/api/v1/grading-rules/${ids.ruleV1}`);
    expect(old.body.supersededAt).not.toBeNull();
    expect(old.body.config.period.compensationFloor).toBeNull();

    const list = await dgA.get('/api/v1/grading-rules');
    expect(list.body.filter((r: { scope: string }) => r.scope === 'institution')).toHaveLength(1);
  });

  it('une version enregistrée ne se modifie ni ne se supprime, même directement en base', async () => {
    await expect(
      fx.owner
        .$executeRaw`UPDATE grading_rules SET name = 'falsifiée' WHERE id = ${ids.ruleV1}::uuid`,
    ).rejects.toThrow(/grading_rules_immutable/);
    await expect(
      fx.owner.$executeRaw`DELETE FROM grading_rules WHERE id = ${ids.ruleV1}::uuid`,
    ).rejects.toThrow(/grading_rules_immutable/);
  });

  it('retient la règle la plus précise, puis la plus générale quand elle est retirée', async () => {
    const prog = await dgA.post('/api/v1/grading-rules').send({
      scope: 'program',
      programId: ids.program,
      academicYearId: ids.y27,
      name: 'Soins infirmiers 2027',
      config: GRADING_PRESETS.lmd_strict.config,
    });
    expect(prog.status).toBe(201);
    const resolved = await dgA.get(
      `/api/v1/grading-rules/resolve?programId=${ids.program}&academicYearId=${ids.y27}`,
    );
    expect(resolved.body.rule.id).toBe(prog.body.id);
    expect(resolved.body.source).toBe('Formation, pour cette année');

    expect((await dgA.post(`/api/v1/grading-rules/${prog.body.id}/retire`)).status).toBe(200);
    const fallback = await dgA.get(
      `/api/v1/grading-rules/resolve?programId=${ids.program}&academicYearId=${ids.y27}`,
    );
    expect(fallback.body.source).toBe('Établissement');
    expect(fallback.body.rule.version).toBe(2);
  });

  it('refuse une règle incohérente', async () => {
    const res = await dgA.post('/api/v1/grading-rules').send({
      scope: 'institution',
      name: 'Erronée',
      config: { ...lmd, subject: { passMark: 25, eliminatoryMark: null } },
    });
    expect(res.status).toBe(400);
  });

  it('simule sur la structure d’une maquette sans rien enregistrer', async () => {
    const structure = await dgA.get(
      `/api/v1/curricula/${ids.cur27}/grading-structure?levelId=${ids.L1}`,
    );
    expect(structure.status).toBe(200);
    expect(structure.body.map((p: { label: string }) => p.label)).toEqual([
      'Semestre 1',
      'Semestre 2',
    ]);
    const subjects = structure.body.flatMap((p: { units: { subjects: { id: string }[] }[] }) =>
      p.units.flatMap((u) => u.subjects),
    ) as { id: string }[];
    const marks = Object.fromEntries(subjects.map((s) => [s.id, { cc: 12, exam: 11 }]));
    const result = await regA
      .post('/api/v1/grading-rules/simulate')
      .send({ config: lmd, periods: structure.body, marks });
    expect(result.status).toBe(200);
    // UE12 (Soins) n'a pas de matière : sa moyenne est incomplète, donc le semestre 2 aussi.
    expect(result.body.periods[0].status).toBe('validated');
    expect(result.body.decision).toBe('incomplete');

    const bad = await regA.post('/api/v1/grading-rules/simulate').send({
      config: lmd,
      periods: structure.body,
      marks: { [subjects[0]!.id]: { exam: 25 } },
    });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('INVALID_MARK');
  });
});

describe('filières : création en une fois et import Excel (D-110)', () => {
  const sheet = async (rows: (string | number)[][]) => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Filières');
    ws.addRow([
      'Nom de la filière',
      'Code',
      'Type de formation',
      'Classes par niveau',
      'Places par classe',
    ]);
    rows.forEach((r) => ws.addRow(r));
    return Buffer.from(await wb.xlsx.writeBuffer());
  };
  const send = (agent: Agent, file: Buffer, apply: boolean) =>
    agent
      .post('/api/v1/programs/import')
      .field('apply', String(apply))
      .field('academicYearId', ids.y27!)
      .attach('file', file, 'filieres.xlsx');
  const classesOf = async (programId: string) =>
    (await dgA.get(`/api/v1/classes?pageSize=100&sort=code&programId=${programId}`)).body.data as {
      code: string;
      capacity: number | null;
    }[];

  it('crée une licence : diplôme existant repris, 3 niveaux et les classes de l’année', async () => {
    const res = await dgA.post('/api/v1/programs/setup').send({
      name: 'Licence en Biologie Médicale',
      code: 'LBMX',
      format: 'licence',
      academicYearId: ids.y27,
      classesPerLevel: 2,
      capacity: 40,
    });
    expect(res.status).toBe(201);
    expect(res.body.classes).toBe(6);
    ids.setup = res.body.id;
    const program = (await dgA.get(`/api/v1/programs/${ids.setup}`)).body;
    expect(program.degree.id).toBe(ids.degree);
    expect(program.levels.map((l: { code: string }) => l.code)).toEqual(['L1', 'L2', 'L3']);
    expect((await classesOf(ids.setup!)).map((c) => c.code)).toEqual([
      'LBMX-L1-A',
      'LBMX-L1-B',
      'LBMX-L2-A',
      'LBMX-L2-B',
      'LBMX-L3-A',
      'LBMX-L3-B',
    ]);
    const again = await dgA
      .post('/api/v1/programs/setup')
      .send({ name: 'Autre', code: 'lbmx', format: 'licence' });
    expect(again.status).toBe(409);
  });

  it('fournit un modèle et affiche un aperçu sans rien enregistrer', async () => {
    const template = await dgA.get('/api/v1/programs/import/template').buffer(true);
    expect(template.status).toBe(200);
    const file = await sheet([
      ['Délégué Médical X', '', 'Formation de 10 mois', '', 30],
      ['Licence en Biologie Médicale', '', 'Licence'],
      ['Filière sans type', 'FST', 'BTS'],
    ]);
    const preview = await send(dgA, file, false);
    expect(preview.status).toBe(200);
    expect(preview.body.applied).toBe(false);
    expect(preview.body.rows.map((r: { status: string }) => r.status)).toEqual([
      'create',
      'exists',
      'error',
    ]);
    expect(preview.body.rows[0]).toMatchObject({ code: 'DMX', classes: 1 });
    expect((await send(dgA, file, true)).status).toBe(422);
    expect((await dgA.get('/api/v1/programs?q=DMX')).body.meta.total).toBe(0);
  });

  it('importe : une formation de 10 mois n’a qu’un niveau et une période', async () => {
    const file = await sheet([['Délégué Médical X', '', 'Formation de 10 mois', '', 30]]);
    const res = await send(dgA, file, true);
    expect(res.body).toMatchObject({ applied: true, created: 1, classesCreated: 1 });
    const id = (await dgA.get('/api/v1/programs?q=DMX')).body.data[0].id as string;
    const program = (await dgA.get(`/api/v1/programs/${id}`)).body;
    expect(program.levels).toHaveLength(1);
    expect(program.degree).toMatchObject({ periodKind: 'year', periodsPerLevel: 1 });
    expect(await classesOf(id)).toMatchObject([{ code: 'DMX-AN1', capacity: 30 }]);
    // Le même fichier une deuxième fois ne crée rien.
    expect((await send(dgA, file, true)).body).toMatchObject({ created: 0 });
  });

  it('change le type : 2 ans → 10 mois → licence, sans toucher au diplôme partagé', async () => {
    const create = (code: string) =>
      dgA.post('/api/v1/programs/setup').send({
        name: `Type ${code}`,
        code,
        format: 'two_years',
        academicYearId: ids.y27,
        classesPerLevel: 1,
      });
    const [id, other] = [(await create('TYA')).body.id, (await create('TYB')).body.id];
    const path = `/api/v1/programs/${id}/format`;
    expect((await regA.post(path).send({ format: 'one_year' })).status).toBe(403);
    expect((await dgB.post(path).send({ format: 'one_year' })).status).toBe(404);
    expect((await dgA.post(path).send({ format: 'bts' })).status).toBe(400);

    const single = await dgA.post(path).send({ format: 'one_year' });
    expect(single.status).toBe(200);
    const read = async (programId: string) =>
      (await dgA.get(`/api/v1/programs/${programId}`)).body as {
        degree: { id: string; periodsPerLevel: number };
        levels: { name: string }[];
      };
    const one = await read(id);
    expect(one.levels.map((l) => l.name)).toEqual(['Année unique']);
    // La classe vide de la 2e année part avec son niveau ; celle de la 1re année reste.
    expect((await classesOf(id)).map((c) => c.code)).toEqual(['TYA-AN1']);
    const shared = await read(other);
    expect(shared.levels).toHaveLength(2);
    expect(shared.degree.id).not.toBe(one.degree.id);

    expect((await dgA.post(path).send({ format: 'licence' })).status).toBe(200);
    const licence = await read(id);
    expect(licence.degree.id).toBe(ids.degree);
    expect(licence.levels.map((l) => l.name)).toEqual(['Licence 1', 'Licence 2', 'Licence 3']);
  });

  it('refuse de changer le type d’une filière qui a des maquettes (409)', async () => {
    const res = await dgA
      .post(`/api/v1/programs/${ids.program}/format`)
      .send({ format: 'one_year' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROGRAM_HAS_CURRICULA');
  });

  it('refuse la scolarité (403) et l’année d’un autre établissement (404)', async () => {
    const file = await sheet([['Isolée', 'ISO', 'Licence']]);
    expect((await send(regA, file, false)).status).toBe(403);
    expect((await regA.get('/api/v1/programs/import/template')).status).toBe(403);
    expect(
      (await regA.post('/api/v1/programs/setup').send({ name: 'X', code: 'X', format: 'licence' }))
        .status,
    ).toBe(403);
    expect((await send(dgB, file, true)).status).toBe(404);
    expect((await dgB.get('/api/v1/programs?q=ISO')).body.meta.total).toBe(0);
  });
});

describe('isolation et permissions', () => {
  it('un autre établissement ne voit rien de la structure de A (404)', async () => {
    for (const path of [
      `/api/v1/degrees/${ids.degree}`,
      `/api/v1/programs/${ids.program}`,
      `/api/v1/subjects/${ids.anat}`,
      `/api/v1/curricula/${ids.cur26}`,
      `/api/v1/classes/${ids.class}`,
      `/api/v1/grading-rules/${ids.ruleV1}`,
    ]) {
      expect((await dgB.get(path)).status, path).toBe(404);
    }
    expect(
      (await dgB.patch(`/api/v1/teaching-units/${ids.ue11}`).send({ credits: 1 })).status,
    ).toBe(404);
    const tree = await dgB.get('/api/v1/academics/tree');
    expect(tree.body).toEqual([]);
    // Codes indépendants d'un établissement à l'autre.
    const own = await dgB.post('/api/v1/degrees').send({
      code: 'LIC',
      name: 'Licence B',
      system: 'lmd',
      periodKind: 'semester',
      periodsPerLevel: 2,
    });
    expect(own.status).toBe(201);
  });

  it('la scolarité lit la structure mais ne la modifie pas (403)', async () => {
    expect((await regA.get('/api/v1/academics/tree')).status).toBe(200);
    expect((await regA.get(`/api/v1/curricula/${ids.cur27}`)).status).toBe(200);
    const denied = [
      regA
        .post('/api/v1/degrees')
        .send({ code: 'X', name: 'X', system: 'lmd', periodKind: 'semester', periodsPerLevel: 2 }),
      regA
        .post('/api/v1/curricula')
        .send({ programId: ids.program, academicYearId: ids.y27, specializationId: ids.spec }),
      regA
        .post('/api/v1/grading-rules')
        .send({ scope: 'institution', name: 'X', config: GRADING_PRESETS.lmd_strict.config }),
    ];
    for (const res of await Promise.all(denied)) expect(res.status).toBe(403);
  });
});
