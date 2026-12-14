/**
 * Tests d'intégration du module 02 (prompt 02, « Tests ») sur une vraie base PostgreSQL :
 * validations de dates, unicité de l'année courante, concurrence sur la numérotation (100 appels parallèles),
 * isolation entre établissements (404) et permissions (403).
 */
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runWithContext } from '../../../core/context/request-context';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';
import { NumberingService } from '../numbering.service';

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
let A: Inst;
let B: Inst;
let dgA: Agent;
let dgB: Agent;
let deA: Agent;
let regA: Agent;
let teacherA: Agent;

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('image-de-test'),
]);

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('A');
  B = await fx.institution('B');
  const role = (inst: Inst, code: string) => {
    const id = inst.roles[code];
    if (!id) throw new Error(`Rôle ${code} absent.`);
    return { memberOf: [{ institutionId: inst.id, roleId: id }] };
  };
  const users = {
    dgA: await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }),
    dgB: await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true }),
    deA: await fx.user('dea', { ...role(A, 'academic_director'), mfa: true }),
    regA: await fx.user('rega', role(A, 'registrar')),
    teacherA: await fx.user('teachera', role(A, 'teacher')),
  };
  dgA = await signIn(app, fx, users.dgA);
  dgB = await signIn(app, fx, users.dgB);
  deA = await signIn(app, fx, users.deA);
  regA = await signIn(app, fx, users.regA);
  teacherA = await signIn(app, fx, users.teacherA);
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe("paramètres de l'établissement", () => {
  it('le DG lit et modifie ; la scolarité lit seulement ; un enseignant ne lit pas', async () => {
    const updated = await dgA
      .patch('/api/v1/institution')
      .send({ officialName: 'Institut Supérieur A', city: 'Dakar', website: 'institut-a.sn' });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      officialName: 'Institut Supérieur A',
      website: 'https://institut-a.sn',
      currency: 'XOF',
    });

    expect((await regA.get('/api/v1/institution')).body.officialName).toBe('Institut Supérieur A');
    expect((await regA.patch('/api/v1/institution').send({ city: 'Thiès' })).status).toBe(403);
    expect((await teacherA.get('/api/v1/institution')).status).toBe(403);

    // B ne voit que ses propres paramètres.
    expect((await dgB.get('/api/v1/institution')).body.officialName).toBeNull();
  });

  it("applique les couleurs de la charte à la session de l'établissement", async () => {
    const res = await dgA
      .patch('/api/v1/institution')
      .send({ brandPrimaryColor: '#670CD7', brandAccentColor: '#0ABA00' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ brandPrimaryColor: '#670cd7', brandAccentColor: '#0aba00' });
    const me = await teacherA.get('/api/v1/auth/me');
    expect(me.body.activeInstitution.brand).toEqual({ primary: '#670cd7', accent: '#0aba00' });
    // B garde les couleurs EDUCORE.
    expect((await dgB.get('/api/v1/auth/me')).body.activeInstitution.brand).toEqual({
      primary: null,
      accent: null,
    });
  });

  it('refuse des données invalides avec des messages en français', async () => {
    const res = await dgA.patch('/api/v1/institution').send({ email: 'pas-un-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it("journalise la modification dans l'audit", async () => {
    const audit = await dgA.get('/api/v1/audit-logs?q=institution.settings.updated');
    // D'autres modifications (charte) peuvent suivre : on cherche celle de la ville.
    const entries = audit.body.data as Array<{
      action: string;
      after: Record<string, unknown> | null;
    }>;
    expect(entries.every((e) => e.action === 'institution.settings.updated')).toBe(true);
    expect(entries.find((e) => e.after?.city === 'Dakar')).toBeDefined();
  });

  it('dépose un logo vérifié, visible par tout membre ; refuse un SVG', async () => {
    const upload = await dgA.post('/api/v1/institution/logo').attach('file', PNG, 'logo.png');
    expect(upload.status).toBe(201);
    expect(upload.body.logoUrl).toMatch(/^\/api\/v1\/institution\/logo\?v=/);

    const logo = await teacherA.get('/api/v1/institution/logo');
    expect(logo.status).toBe(200);
    expect(logo.headers['content-type']).toBe('image/png');
    expect(Buffer.from(logo.body as Buffer).equals(PNG)).toBe(true);

    const svg = await dgA
      .post('/api/v1/institution/logo')
      .attach('file', Buffer.from('<svg onload="alert(1)"/>'), 'logo.png');
    expect(svg.status).toBe(415);
    expect(svg.body.error.code).toBe('FILE_TYPE_NOT_ALLOWED');

    expect((await regA.post('/api/v1/institution/logo').attach('file', PNG, 'l.png')).status).toBe(
      403,
    );
    expect((await dgB.get('/api/v1/institution/logo')).status).toBe(404);
  });

  it("dépose l'emblème à côté du logo et l'annonce dans la session ; le retire", async () => {
    const upload = await dgA.post('/api/v1/institution/emblem').attach('file', PNG, 'embleme.png');
    expect(upload.status).toBe(201);
    expect(upload.body.emblemUrl).toMatch(/^\/api\/v1\/institution\/emblem\?v=/);
    expect(upload.body.logoUrl).toBeTruthy();

    const me = await teacherA.get('/api/v1/auth/me');
    expect(me.body.activeInstitution.emblemUrl).toBe(upload.body.emblemUrl);
    expect((await teacherA.get('/api/v1/institution/emblem')).status).toBe(200);
    expect((await dgB.get('/api/v1/institution/emblem')).status).toBe(404);
    expect((await regA.delete('/api/v1/institution/emblem')).status).toBe(403);

    const removed = await dgA.delete('/api/v1/institution/emblem');
    expect(removed.status).toBe(200);
    expect(removed.body.emblemUrl).toBeNull();
    expect((await teacherA.get('/api/v1/institution/emblem')).status).toBe(404);
  });

  it('dépose les fonds de la carte d’étudiant (recto, verso), servis dans son établissement seulement', async () => {
    const front = await dgA.post('/api/v1/institution/card-front').attach('file', PNG, 'recto.png');
    expect(front.status).toBe(201);
    expect(front.body.cardFrontUrl).toMatch(/^\/api\/v1\/institution\/card-front\?v=/);
    const back = await dgA.post('/api/v1/institution/card-back').attach('file', PNG, 'verso.png');
    expect(back.status).toBe(201);
    expect(back.body.cardBackUrl).toMatch(/^\/api\/v1\/institution\/card-back\?v=/);

    expect((await dgA.get('/api/v1/institution/card-front')).status).toBe(200);
    expect((await dgB.get('/api/v1/institution/card-front')).status).toBe(404);
    expect(
      (await regA.post('/api/v1/institution/card-back').attach('file', PNG, 'v.png')).status,
    ).toBe(403);

    const removed = await dgA.delete('/api/v1/institution/card-back');
    expect(removed.status).toBe(200);
    expect(removed.body.cardBackUrl).toBeNull();
    expect(removed.body.cardFrontUrl).toBe(front.body.cardFrontUrl);
    expect((await dgA.get('/api/v1/institution/card-back')).status).toBe(404);
  });
});

describe('signataires', () => {
  it('signature chiffrée, servie seulement dans son établissement et aux gestionnaires', async () => {
    const created = await dgA
      .post('/api/v1/institution/signatories')
      .send({ fullName: 'Awa Ndiaye', title: 'La Directrice générale' });
    expect(created.status).toBe(201);
    const id = created.body.id as string;

    const signed = await dgA
      .post(`/api/v1/institution/signatories/${id}/signature`)
      .attach('file', PNG, 'signature.png');
    expect(signed.status).toBe(201);
    expect(signed.body.signatureUrl).toBeTruthy();

    const file = await dgA.get(`/api/v1/institution/signatories/${id}/signature`);
    expect(file.status).toBe(200);
    expect(file.headers['cache-control']).toBe('no-store');
    expect(Buffer.from(file.body as Buffer).equals(PNG)).toBe(true);

    expect((await regA.get(`/api/v1/institution/signatories/${id}/signature`)).status).toBe(403);
    expect((await dgB.get(`/api/v1/institution/signatories/${id}/signature`)).status).toBe(404);
    expect(
      (await dgB.patch(`/api/v1/institution/signatories/${id}`).send({ title: 'x' })).status,
    ).toBe(404);
  });
});

describe('campus, départements et salles', () => {
  let campusId: string;

  it('crée un campus et refuse un code déjà pris (sans tenir compte de la casse)', async () => {
    const res = await dgA
      .post('/api/v1/campuses')
      .send({ code: 'DKR', name: 'Campus de Dakar', isMain: true });
    expect(res.status).toBe(201);
    campusId = res.body.id;
    const dup = await dgA.post('/api/v1/campuses').send({ code: 'dkr', name: 'Autre' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CODE_TAKEN');

    // Le même code est libre dans un autre établissement.
    expect((await dgB.post('/api/v1/campuses').send({ code: 'DKR', name: 'Dakar B' })).status).toBe(
      201,
    );
  });

  it('un seul campus principal par établissement', async () => {
    const second = await dgA
      .post('/api/v1/campuses')
      .send({ code: 'THS', name: 'Thiès', isMain: true });
    expect(second.status).toBe(201);
    const list = await dgA.get('/api/v1/campuses');
    expect(list.body.data.filter((c: { isMain: boolean }) => c.isMain)).toHaveLength(1);
    await dgA.patch(`/api/v1/campuses/${campusId}`).send({ isMain: true });
  });

  it('interdit de supprimer un campus qui a des données liées : il faut l’archiver', async () => {
    const dept = await deA
      .post('/api/v1/departments')
      .send({ campusId, code: 'INFO', name: 'Informatique' });
    expect(dept.status).toBe(201);

    const del = await dgA.delete(`/api/v1/campuses/${campusId}`);
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('HAS_LINKED_DATA');

    const other = await dgA.post('/api/v1/campuses').send({ code: 'ZIG', name: 'Ziguinchor' });
    expect((await dgA.post(`/api/v1/campuses/${other.body.id}/archive`)).status).toBe(200);
    const visible = await dgA.get('/api/v1/campuses');
    expect(visible.body.data.map((c: { code: string }) => c.code)).not.toContain('ZIG');
    const all = await dgA.get('/api/v1/campuses?includeArchived=true');
    expect(all.body.data.map((c: { code: string }) => c.code)).toContain('ZIG');

    const inArchived = await deA
      .post('/api/v1/departments')
      .send({ campusId: other.body.id, code: 'GEST', name: 'Gestion' });
    expect(inArchived.status).toBe(409);
    expect(inArchived.body.error.code).toBe('CAMPUS_ARCHIVED');

    expect((await dgA.delete(`/api/v1/campuses/${other.body.id}`)).status).toBe(204);
  });

  it('valide les salles et refuse un doublon dans le même bâtiment', async () => {
    const bad = await deA
      .post('/api/v1/rooms')
      .send({ campusId, name: 'A1', type: 'classroom', capacity: 0 });
    expect(bad.status).toBe(400);
    const ok = await deA
      .post('/api/v1/rooms')
      .send({ campusId, building: 'Bâtiment A', name: 'A1', type: 'classroom', capacity: 40 });
    expect(ok.status).toBe(201);
    expect(ok.body.campusName).toBe('Campus de Dakar');
    const dup = await deA
      .post('/api/v1/rooms')
      .send({ campusId, building: 'bâtiment a', name: 'a1', type: 'lab', capacity: 20 });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('ROOM_NAME_TAKEN');
  });

  it("isolation : B n'accède à aucune donnée de A (404)", async () => {
    expect((await dgB.get(`/api/v1/campuses/${campusId}`)).status).toBe(404);
    expect((await dgB.patch(`/api/v1/campuses/${campusId}`).send({ name: 'x' })).status).toBe(404);
    expect((await dgB.delete(`/api/v1/campuses/${campusId}`)).status).toBe(404);
    const deptInA = await dgB
      .post('/api/v1/departments')
      .send({ campusId, code: 'HACK', name: 'Intrusion' });
    expect(deptInA.status).toBe(404);
    const list = await dgB.get('/api/v1/rooms');
    expect(list.body.meta.total).toBe(0);
  });

  it('permissions : la scolarité lit mais ne crée pas ; un enseignant ne lit pas', async () => {
    expect((await regA.get('/api/v1/campuses')).status).toBe(200);
    expect((await regA.post('/api/v1/campuses').send({ code: 'X', name: 'X' })).status).toBe(403);
    expect((await deA.post('/api/v1/campuses').send({ code: 'X', name: 'X' })).status).toBe(403);
    expect((await teacherA.get('/api/v1/campuses')).status).toBe(403);
  });

  it('pagination, recherche et tri côté serveur', async () => {
    const res = await dgA.get('/api/v1/campuses?pageSize=1&sort=-name');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].name).toBe('Thiès');
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    const search = await dgA.get('/api/v1/campuses?q=dak');
    expect(search.body.data.map((c: { code: string }) => c.code)).toEqual(['DKR']);
  });

  it('sélecteur de campus du header : filtre par défaut des listes, jamais un campus d’un autre établissement', async () => {
    // Ouvert à tout membre (l'enseignant ne lit pas les campus, mais voit le sélecteur).
    const opts = await teacherA.get('/api/v1/campuses/options');
    expect(opts.status).toBe(200);
    expect(opts.body.selected).toBeNull();
    const thies = opts.body.campuses.find((c: { name: string }) => c.name === 'Thiès');
    expect(opts.body.campuses.map((c: { code: string }) => c.code)).toContain('DKR');

    const roomNames = async (query = '') =>
      ((await deA.get(`/api/v1/rooms${query}`)).body.data as { name: string }[]).map((r) => r.name);
    expect(await roomNames()).toContain('A1');

    const chosen = await deA.post('/api/v1/campuses/select').send({ campusId: thies.id });
    expect(chosen.status).toBe(200);
    expect(chosen.body.name).toBe('Thiès');
    expect((await deA.get('/api/v1/campuses/options')).body.selected.id).toBe(thies.id);
    expect(await roomNames()).not.toContain('A1');
    // Un filtre explicite reste prioritaire.
    expect(await roomNames(`?campusId=${campusId}`)).toContain('A1');
    // Le choix est propre à la session : le DG n'est pas filtré.
    expect(
      ((await dgA.get('/api/v1/rooms')).body.data as { name: string }[]).map((r) => r.name),
    ).toContain('A1');

    expect((await deA.post('/api/v1/campuses/select').send({ campusId: null })).status).toBe(200);
    expect(await roomNames()).toContain('A1');

    expect((await dgB.post('/api/v1/campuses/select').send({ campusId })).status).toBe(404);
    expect((await deA.post('/api/v1/campuses/select').send({ campusId: 'x' })).status).toBe(400);
  });
});

describe('années et périodes académiques', () => {
  let y1: string;
  let y2: string;

  it('valide les dates et refuse les chevauchements entre années', async () => {
    const inverted = await deA
      .post('/api/v1/academic-years')
      .send({ name: '2026-2027', startDate: '2027-07-31', endDate: '2026-10-01' });
    expect(inverted.status).toBe(400);

    const first = await deA
      .post('/api/v1/academic-years')
      .send({ name: '2025-2026', startDate: '2025-10-01', endDate: '2026-07-31' });
    expect(first.status).toBe(201);
    expect(first.body.status).toBe('preparation');
    y1 = first.body.id;

    const overlap = await deA
      .post('/api/v1/academic-years')
      .send({ name: '2026-2027', startDate: '2026-07-01', endDate: '2027-07-31' });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('ACADEMIC_YEAR_OVERLAP');

    const second = await deA
      .post('/api/v1/academic-years')
      .send({ name: '2026-2027', startDate: '2026-10-01', endDate: '2027-07-31' });
    expect(second.status).toBe(201);
    y2 = second.body.id;

    // Mêmes dates dans un autre établissement : permis.
    expect(
      (
        await dgB
          .post('/api/v1/academic-years')
          .send({ name: '2025-2026', startDate: '2025-10-01', endDate: '2026-07-31' })
      ).status,
    ).toBe(201);
  });

  it('les périodes sont incluses dans leur année et ne se chevauchent pas à type égal', async () => {
    const outside = await deA.post(`/api/v1/academic-years/${y1}/periods`).send({
      name: 'Semestre 1',
      type: 'semester',
      startDate: '2025-09-01',
      endDate: '2026-02-15',
    });
    expect(outside.status).toBe(400);
    expect(outside.body.error.code).toBe('PERIOD_OUTSIDE_YEAR');

    const s1 = await deA.post(`/api/v1/academic-years/${y1}/periods`).send({
      name: 'Semestre 1',
      type: 'semester',
      startDate: '2025-10-01',
      endDate: '2026-02-15',
    });
    expect(s1.status).toBe(201);

    const overlap = await deA.post(`/api/v1/academic-years/${y1}/periods`).send({
      name: 'Semestre 2',
      type: 'semester',
      startDate: '2026-02-15',
      endDate: '2026-07-31',
    });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('PERIOD_OVERLAP');

    const exams = await deA
      .post(`/api/v1/academic-years/${y1}/periods`)
      .send({ name: 'Examens S1', type: 'exams', startDate: '2026-02-01', endDate: '2026-02-15' });
    expect(exams.status).toBe(201);

    // Réduire l'année au point d'exclure une période est refusé.
    const shrink = await deA.patch(`/api/v1/academic-years/${y1}`).send({ endDate: '2026-01-31' });
    expect(shrink.status).toBe(409);
    expect(shrink.body.error.code).toBe('PERIODS_OUTSIDE_YEAR');
  });

  it('une seule année courante par établissement', async () => {
    expect((await deA.post(`/api/v1/academic-years/${y1}/set-current`)).body.isCurrent).toBe(true);
    expect((await deA.post(`/api/v1/academic-years/${y2}/set-current`)).body.isCurrent).toBe(true);
    const list = await deA.get('/api/v1/academic-years');
    const current = list.body.data.filter((y: { isCurrent: boolean }) => y.isCurrent);
    expect(current.map((y: { id: string }) => y.id)).toEqual([y2]);
  });

  it('clôture : réservée au DG, interdite sur l’année courante, puis lecture seule', async () => {
    expect((await deA.post(`/api/v1/academic-years/${y1}/open`)).body.status).toBe('open');
    expect((await deA.post(`/api/v1/academic-years/${y1}/close`)).status).toBe(403);

    await dgA.post(`/api/v1/academic-years/${y2}/open`);
    const closeCurrent = await dgA.post(`/api/v1/academic-years/${y2}/close`);
    expect(closeCurrent.status).toBe(409);
    expect(closeCurrent.body.error.code).toBe('CURRENT_YEAR');

    const closed = await dgA.post(`/api/v1/academic-years/${y1}/close`);
    expect(closed.status).toBe(200);
    expect(closed.body.status).toBe('closed');
    expect(closed.body.periods).toHaveLength(2);

    const edit = await deA.patch(`/api/v1/academic-years/${y1}`).send({ name: 'Renommée' });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('ACADEMIC_YEAR_CLOSED');
    const period = closed.body.periods[0].id as string;
    expect((await deA.delete(`/api/v1/academic-periods/${period}`)).status).toBe(409);
    expect((await deA.post(`/api/v1/academic-years/${y1}/set-current`)).status).toBe(409);
    expect((await deA.delete(`/api/v1/academic-years/${y1}`)).status).toBe(409);
  });

  it("sélecteur du header : tout membre choisit une année de son établissement, jamais d'un autre", async () => {
    const options = await teacherA.get('/api/v1/academic-years/options');
    expect(options.status).toBe(200);
    expect(options.body.selected.id).toBe(y2);
    expect(options.body.years).toHaveLength(2);

    expect(
      (await teacherA.post('/api/v1/academic-years/select').send({ academicYearId: y1 })).status,
    ).toBe(200);
    expect((await teacherA.get('/api/v1/academic-years/options')).body.selected.id).toBe(y1);

    const yearsB = await dgB.get('/api/v1/academic-years');
    const foreign = yearsB.body.data[0].id as string;
    expect(
      (await teacherA.post('/api/v1/academic-years/select').send({ academicYearId: foreign }))
        .status,
    ).toBe(404);
    expect((await dgB.get(`/api/v1/academic-years/${y1}`)).status).toBe(404);
  });
});

describe('numérotation', () => {
  it('100 appels parallèles donnent 100 numéros uniques et consécutifs', async () => {
    const numbering = app.get(NumberingService);
    const numbers = await Promise.all(
      Array.from({ length: 100 }, () =>
        runWithContext({ institutionId: A.id }, () => numbering.next('invoice')),
      ),
    );
    expect(new Set(numbers).size).toBe(100);
    const year = new Date().getUTCFullYear();
    const sorted = [...numbers].sort();
    expect(sorted[0]).toBe(`FAC-${year}-000001`);
    expect(sorted[99]).toBe(`FAC-${year}-000100`);

    // Compteur propre à chaque établissement.
    const inB = await runWithContext({ institutionId: B.id }, () => numbering.next('invoice'));
    expect(inB).toBe(`FAC-${year}-000001`);
  });

  it('un numéro pris dans une transaction annulée n’est pas consommé', async () => {
    const numbering = app.get(NumberingService);
    const prisma = app.get((await import('../../../core/database/prisma.service')).PrismaService);
    await expect(
      runWithContext({ institutionId: A.id }, () =>
        prisma.tx(async (tx) => {
          await numbering.next('receipt', { client: tx });
          throw new Error('annulation');
        }),
      ),
    ).rejects.toThrow('annulation');
    const next = await runWithContext({ institutionId: A.id }, () => numbering.next('receipt'));
    expect(next).toMatch(/-000001$/);
  });

  it('paramétrage : format validé, aperçu, réservé au DG', async () => {
    const bad = await dgA
      .put('/api/v1/numbering-sequences/student_matricule')
      .send({ prefix: 'ETU', format: '{PREFIX}-{YYYY}', reset: 'yearly' });
    expect(bad.status).toBe(400);

    const ok = await dgA
      .put('/api/v1/numbering-sequences/student_matricule')
      .send({ prefix: 'IA', format: '{PREFIX}/{AY}/{SEQ:4}', reset: 'academic_year' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ configured: true, preview: 'IA/2026-2027/0001' });

    const list = await dgA.get('/api/v1/numbering-sequences');
    const invoice = list.body.find((s: { type: string }) => s.type === 'invoice');
    expect(invoice.currentValue).toBe(100);

    expect((await deA.get('/api/v1/numbering-sequences')).status).toBe(403);
    expect((await dgA.put('/api/v1/numbering-sequences/unknown').send(ok.body)).status).toBe(400);
  });
});
