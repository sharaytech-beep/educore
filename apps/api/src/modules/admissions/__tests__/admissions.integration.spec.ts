/**
 * Tests d'intégration du module 06 (prompt 06, « Tests ») sur PostgreSQL : parcours complet du candidat (compte,
 * brouillon, pièces, dépôt, frais), machine à états, campagne close, pièces obligatoires, évaluations confidentielles,
 * décision proposée puis validée, conversion idempotente qui publie admission.accepted, isolation (404), refus 403.
 */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  PASSWORD,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';
import {
  DomainEventsService,
  type DomainEventEnvelope,
} from '../../../core/events/domain-events.service';
import type { AdmissionAcceptedPayload } from '@educore/validation';

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
let A: Inst;
let B: Inst;
let slugA: string;
let dgA: Agent;
let regA: Agent;
let dirA: Agent;
let teacherA: Agent;
let dgB: Agent;
let cand: Agent;
let cand2: Agent;
const received: DomainEventEnvelope<AdmissionAcceptedPayload>[] = [];

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const ids: Record<string, string> = {};
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const pub = (path = '') => `/api/v1/public/admissions/${slugA}${path}`;

beforeAll(async () => {
  app = await createTestApp(env, mail);
  app
    .get(DomainEventsService)
    .subscribe<AdmissionAcceptedPayload>('admission.accepted', 'test.admissions', async (event) => {
      received.push(event);
    });
  A = await fx.institution('AdmA');
  B = await fx.institution('AdmB');
  slugA = `adma-${fx.run}`;
  dgA = await signIn(app, fx, await fx.user('dga', { ...role(A, 'institution_admin'), mfa: true }));
  regA = await signIn(app, fx, await fx.user('rega', role(A, 'registrar')));
  dirA = await signIn(
    app,
    fx,
    await fx.user('dira', { ...role(A, 'academic_director'), mfa: true }),
  );
  teacherA = await signIn(app, fx, await fx.user('teachera', role(A, 'teacher')));
  dgB = await signIn(app, fx, await fx.user('dgb', { ...role(B, 'institution_admin'), mfa: true }));
  cand = await signIn(app, fx, await fx.user('cand'));

  const year = await dgA
    .post('/api/v1/academic-years')
    .send({ name: '2026-2027', startDate: '2026-10-01', endDate: '2027-07-31' });
  ids.year = year.body.id;
  const degree = await dgA.post('/api/v1/degrees').send({
    code: 'LIC',
    name: 'Licence',
    system: 'lmd',
    periodKind: 'semester',
    periodsPerLevel: 2,
  });
  const program = await dgA
    .post('/api/v1/programs')
    .send({ degreeId: degree.body.id, code: 'SI', name: 'Soins infirmiers', type: 'professional' });
  ids.program = program.body.id;
  const level = await dgA
    .post(`/api/v1/programs/${ids.program}/levels`)
    .send({ code: 'L1', name: 'Licence 1', rank: 1 });
  ids.level = level.body.id;
  expect(ids.level).toBeDefined();
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('campagnes et pièces exigées', () => {
  it('crée, paramètre et publie une campagne ; refuse la publication sans formation', async () => {
    const res = await regA.post('/api/v1/admission-campaigns').send({
      academicYearId: ids.year,
      title: 'Admissions 2026-2027',
      opensOn: '2026-01-01',
      closesOn: '2027-12-31',
      applicationFee: 10000,
      criteria: [
        { key: 'dossier', label: 'Qualité du dossier', max: 10 },
        { key: 'entretien', label: 'Entretien', max: 10 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.applicationFee).toBe('10000');
    ids.campaign = res.body.id;

    const early = await regA.post(`/api/v1/admission-campaigns/${ids.campaign}/publish`);
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('CAMPAIGN_WITHOUT_PROGRAM');

    const programs = await regA
      .put(`/api/v1/admission-campaigns/${ids.campaign}/programs`)
      .send({ programs: [{ programId: ids.program, levelId: ids.level, capacity: 40 }] });
    expect(programs.status).toBe(200);
    expect(programs.body.programs[0].levelName).toBe('Licence 1');

    const published = await regA.post(`/api/v1/admission-campaigns/${ids.campaign}/publish`);
    expect(published.status).toBe(200);
    expect(published.body.isOpen).toBe(true);

    const closed = await regA.post('/api/v1/admission-campaigns').send({
      academicYearId: ids.year,
      title: 'Session close',
      opensOn: '2026-01-01',
      closesOn: '2026-01-31',
    });
    ids.closedCampaign = closed.body.id;
    await regA
      .put(`/api/v1/admission-campaigns/${ids.closedCampaign}/programs`)
      .send({ programs: [{ programId: ids.program }] });
    await regA.post(`/api/v1/admission-campaigns/${ids.closedCampaign}/publish`);
  });

  it('déclare les pièces exigées (code unique) ', async () => {
    const id = await regA.post('/api/v1/required-documents').send({
      code: 'CNI',
      label: 'Pièce d’identité',
      acceptedFormats: ['pdf', 'jpeg'],
      maxSizeMb: 2,
    });
    expect(id.status).toBe(201);
    ids.docCni = id.body.id;
    const diploma = await regA.post('/api/v1/required-documents').send({
      programId: ids.program,
      code: 'BAC',
      label: 'Relevé du baccalauréat',
      acceptedFormats: ['pdf'],
    });
    expect(diploma.status).toBe(201);
    ids.docBac = diploma.body.id;
    const dup = await regA
      .post('/api/v1/required-documents')
      .send({ code: 'cni', label: 'Doublon' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CODE_TAKEN');
  });

  it('un enseignant ne gère pas les campagnes (403) ; un autre établissement ne les voit pas (404)', async () => {
    expect((await teacherA.get('/api/v1/admission-campaigns')).status).toBe(403);
    expect((await dgB.get(`/api/v1/admission-campaigns/${ids.campaign}`)).status).toBe(404);
  });
});

describe('espace candidat', () => {
  it('affiche les campagnes ouvertes et crée un compte sans révéler les adresses existantes', async () => {
    const info = await request(app.getHttpServer()).get(pub());
    expect(info.status).toBe(200);
    expect(info.body.campaigns.map((c: { id: string }) => c.id)).toEqual([ids.campaign]);

    const body = {
      firstName: 'Awa',
      lastName: 'Diop',
      email: fx.email('cand2'),
      password: PASSWORD,
    };
    const first = await request(app.getHttpServer()).post(pub('/register')).send(body);
    expect(first.status).toBe(200);
    const again = await request(app.getHttpServer()).post(pub('/register')).send(body);
    expect(again.body.message).toBe(first.body.message);
    expect(mail.sent.filter((m) => m.to === body.email)).toHaveLength(1);

    cand2 = request.agent(app.getHttpServer());
    const login = await cand2
      .post('/api/v1/auth/login')
      .send({ email: body.email, password: PASSWORD });
    expect(login.status).toBe(200);

    expect(
      (await request(app.getHttpServer()).get('/api/v1/public/admissions/inconnu')).status,
    ).toBe(404);
  });

  it('refuse une campagne close', async () => {
    const res = await cand.post(pub('/applications')).send({ campaignId: ids.closedCampaign });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CAMPAIGN_CLOSED');
  });

  it('commence un dossier (une seule par campagne) et le complète', async () => {
    const res = await cand.post(pub('/applications')).send({ campaignId: ids.campaign });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('draft');
    expect(res.body.programId).toBe(ids.program);
    ids.app = res.body.id;
    const again = await cand.post(pub('/applications')).send({ campaignId: ids.campaign });
    expect(again.body.id).toBe(ids.app);

    const patch = await cand.patch(pub(`/applications/${ids.app}`)).send({
      birthDate: '2005-03-14',
      birthPlace: 'Thiès',
      sex: 'F',
      nationality: 'Sénégalaise',
      phone: '+221770000000',
      lastDiploma: 'Baccalauréat S2',
      diplomaYear: 2025,
      previousSchool: 'Lycée Malick Sy',
      diplomaAverage: 13.5,
      consent: true,
    });
    expect(patch.status).toBe(200);
    expect(patch.body.consentedAt).not.toBeNull();
    expect(patch.body.diplomaAverage).toBe(13.5);

    // Un autre candidat ne voit pas ce dossier.
    expect((await cand2.get(pub(`/applications/${ids.app}`))).status).toBe(404);
  });

  it('exige les pièces obligatoires, puis vérifie leur format', async () => {
    const missing = await cand.post(pub(`/applications/${ids.app}/submit`));
    expect(missing.status).toBe(409);
    expect(missing.body.error.code).toBe('MISSING_DOCUMENTS');
    expect(missing.body.error.details).toHaveLength(2);

    const wrong = await cand
      .post(pub(`/applications/${ids.app}/documents/${ids.docBac}`))
      .attach('file', Buffer.from('pas un pdf'), 'bac.pdf');
    expect(wrong.status).toBe(415);
    expect(wrong.body.error.code).toBe('FILE_TYPE_NOT_ALLOWED');

    for (const doc of [ids.docCni, ids.docBac]) {
      const ok = await cand
        .post(pub(`/applications/${ids.app}/documents/${doc}`))
        .attach('file', PDF, 'piece.pdf');
      expect(ok.status).toBe(201);
    }
  });

  it('dépose le dossier : numéro attribué, en attente du paiement des frais', async () => {
    const res = await cand.post(pub(`/applications/${ids.app}/submit`));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('pending_payment');
    expect(res.body.number).toMatch(/^CAND-\d{4}-\d{5}$/);
    expect(res.body.canEdit).toBe(false);

    const edit = await cand.patch(pub(`/applications/${ids.app}`)).send({ phone: '+221' });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('APPLICATION_LOCKED');
  });

  it('un compte non confirmé ne peut pas déposer', async () => {
    const start = await cand2.post(pub('/applications')).send({ campaignId: ids.campaign });
    expect(start.status).toBe(201);
    ids.app2 = start.body.id;
    const res = await cand2.post(pub(`/applications/${ids.app2}/submit`));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });
});

describe('instruction par l’établissement', () => {
  it('ne montre pas les brouillons ; confirme les frais (scolarité ou caisse)', async () => {
    const list = await regA.get('/api/v1/applications?campaignId=' + ids.campaign);
    expect(list.status).toBe(200);
    expect(list.body.data.map((a: { id: string }) => a.id)).toEqual([ids.app]);
    expect((await regA.get(`/api/v1/applications/${ids.app2}`)).status).toBe(404);

    const fee = await regA
      .post(`/api/v1/applications/${ids.app}/fee`)
      .send({ reference: 'REC-001' });
    expect(fee.status).toBe(200);
    expect(fee.body.status).toBe('submitted');
    expect(fee.body.feePaid).toBe(true);
  });

  it('applique la machine à états', async () => {
    const bad = await regA
      .post(`/api/v1/applications/${ids.app}/status`)
      .send({ status: 'accepted' });
    expect(bad.status).toBe(409);
    expect(bad.body.error.code).toBe('INVALID_TRANSITION');

    const incomplete = await regA
      .post(`/api/v1/applications/${ids.app}/status`)
      .send({ status: 'incomplete', reason: 'Relevé illisible : déposez une copie nette.' });
    expect(incomplete.status).toBe(200);
    expect(incomplete.body.status).toBe('incomplete');
    const detail = await regA.get(`/api/v1/applications/${ids.app}`);
    const bac = detail.body.documents.find(
      (d: { requiredDocumentId: string }) => d.requiredDocumentId === ids.docBac,
    );
    const rejected = await regA
      .post(`/api/v1/applications/${ids.app}/documents/${bac.id}/review`)
      .send({ status: 'rejected', comment: 'Illisible.' });
    expect(rejected.status).toBe(200);

    // Le candidat voit le motif, remplace la pièce et redépose : retour à l'étude.
    const seen = await cand.get(pub(`/applications/${ids.app}`));
    expect(seen.body.canEdit).toBe(true);
    expect(seen.body.history.at(-1).reason).toContain('Relevé illisible');
    const blocked = await cand.post(pub(`/applications/${ids.app}/submit`));
    expect(blocked.body.error.code).toBe('MISSING_DOCUMENTS');
    await cand
      .post(pub(`/applications/${ids.app}/documents/${ids.docBac}`))
      .attach('file', PDF, 'bac.pdf');
    const back = await cand.post(pub(`/applications/${ids.app}/submit`));
    expect(back.status).toBe(200);
    expect(back.body.status).toBe('under_review');
  });

  it('les évaluations restent confidentielles et suivent la grille', async () => {
    const options = await regA.get('/api/v1/applications/reviewer-options');
    expect(options.status).toBe(200);
    const director = options.body.find((o: { name: string }) => o.name.startsWith('dira'));
    expect(director).toBeDefined();
    const assign = await regA
      .put(`/api/v1/applications/${ids.app}/reviewers`)
      .send({ userIds: [director.id] });
    expect(assign.status).toBe(200);

    const notMine = await regA
      .put(`/api/v1/applications/${ids.app}/my-review`)
      .send({ scores: {} });
    expect(notMine.status).toBe(403);
    expect(notMine.body.error.code).toBe('REVIEW_NOT_ASSIGNED');

    const tooHigh = await dirA
      .put(`/api/v1/applications/${ids.app}/my-review`)
      .send({ scores: { dossier: 12 } });
    expect(tooHigh.status).toBe(400);
    const review = await dirA.put(`/api/v1/applications/${ids.app}/my-review`).send({
      scores: { dossier: 8, entretien: 7 },
      recommendation: 'accepted',
      comment: 'Très bon dossier.',
      submit: true,
    });
    expect(review.status).toBe(200);
    expect(review.body.reviews[0].total).toBe(15);

    const asCandidate = await cand.get(pub(`/applications/${ids.app}`));
    expect(JSON.stringify(asCandidate.body)).not.toContain('Très bon dossier');
    expect(asCandidate.body.reviews).toBeUndefined();
  });

  it('la décision est proposée puis validée par une personne habilitée', async () => {
    const proposed = await regA
      .post(`/api/v1/applications/${ids.app}/decision`)
      .send({ decision: 'accepted', reason: 'Avis favorable de la commission.' });
    expect(proposed.status).toBe(200);
    expect(proposed.body.status).toBe('under_review');

    expect(
      (await regA.post(`/api/v1/applications/${ids.app}/decision/validate`).send({ approve: true }))
        .status,
    ).toBe(403);
    const early = await regA.post(`/api/v1/applications/${ids.app}/convert`);
    expect(early.body.error.code).toBe('NOT_ACCEPTED');

    const validated = await dirA
      .post(`/api/v1/applications/${ids.app}/decision/validate`)
      .send({ approve: true });
    expect(validated.status).toBe(200);
    expect(validated.body.status).toBe('accepted');
    expect(validated.body.decisions[0].validatedByName).toContain('dira');
  });

  it('convertit le candidat admis une seule fois et publie admission.accepted', async () => {
    const first = await regA.post(`/api/v1/applications/${ids.app}/convert`);
    expect(first.status).toBe(200);
    expect(first.body.alreadyConverted).toBe(false);
    expect(first.body.convertedAt).not.toBeNull();
    const second = await regA.post(`/api/v1/applications/${ids.app}/convert`);
    expect(second.body.alreadyConverted).toBe(true);

    // Les fichiers de tests partagent la base : une autre application de test peut distribuer l'événement à sa
    // place ; on vérifie donc l'événement publié dans la table, et la distribution locale seulement si elle a eu lieu.
    await app.get(DomainEventsService).drain();
    const rows = await fx.owner.domainEvent.findMany({
      where: { institutionId: A.id, type: 'admission.accepted' },
    });
    const events = rows
      .map((r) => ({
        institutionId: r.institutionId,
        payload: r.payload as unknown as AdmissionAcceptedPayload,
      }))
      .filter((e) => e.payload.applicationId === ids.app);
    expect(events).toHaveLength(1);
    expect(received.filter((e) => e.payload.applicationId === ids.app).length).toBeLessThanOrEqual(
      1,
    );
    const payload = events[0]!.payload;
    expect(payload.programId).toBe(ids.program);
    expect(payload.levelId).toBe(ids.level);
    expect(payload.academicYearId).toBe(ids.year);
    expect(payload.identity.birthPlace).toBe('Thiès');
    expect(payload.documents.map((d) => d.code).sort()).toEqual(['BAC', 'CNI']);
    expect(events[0]!.institutionId).toBe(A.id);
  });

  it('isolation : un autre établissement reçoit 404 ; le candidat ne peut pas utiliser le back-office', async () => {
    expect((await dgB.get(`/api/v1/applications/${ids.app}`)).status).toBe(404);
    expect(
      (await dgB.post(`/api/v1/applications/${ids.app}/status`).send({ status: 'cancelled' }))
        .status,
    ).toBe(404);
    const list = await dgB.get('/api/v1/applications');
    expect(list.body.data).toHaveLength(0);
    expect((await cand.get('/api/v1/applications')).status).toBe(403);
  });

  it('exporte la liste en Excel', async () => {
    const res = await regA.get('/api/v1/applications/export').buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
  });

  it('génère la lettre d’admission et l’accusé de réception (PDF)', async () => {
    const letter = await regA
      .post(`/api/v1/applications/${ids.app}/letters/admission`)
      .send({})
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(letter.status).toBe(200);
    expect((letter.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const refusal = await regA.post(`/api/v1/applications/${ids.app}/letters/refusal`).send({});
    expect(refusal.status).toBe(409);
    const ack = await cand.get(pub(`/applications/${ids.app}/acknowledgement.pdf`));
    expect(ack.status).toBe(200);
    expect(ack.headers['content-type']).toBe('application/pdf');
  }, 60_000);

  it('le candidat peut retirer un dossier non converti', async () => {
    const res = await cand2
      .post(pub(`/applications/${ids.app2}/withdraw`))
      .send({ reason: 'Autre choix.' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    expect(res.body.canWithdraw).toBe(false);
  });
});

describe('demande d’admission rapide (formulaire du site)', () => {
  const quick = () => ({
    campaignId: ids.campaign,
    programId: ids.program,
    firstName: 'Fatou',
    lastName: 'Sarr',
    birthDate: '2006-05-02',
    birthPlace: 'Dakar',
    email: fx.email('rapide'),
    phone: '+221770000001',
    sex: 'F',
    nationality: 'Sénégal',
    lastDiploma: 'Baccalauréat',
    consent: true,
  });

  it('exige le consentement', async () => {
    const res = await request(app.getHttpServer())
      .post(pub('/quick-apply'))
      .send({ ...quick(), consent: false });
    expect(res.status).toBe(400);
  });

  it('crée le compte, dépose le dossier (à compléter : pièces manquantes) et envoie le lien du mot de passe', async () => {
    const res = await request(app.getHttpServer()).post(pub('/quick-apply')).send(quick());
    expect(res.status).toBe(200);
    const sent = mail.sent.filter((m) => m.to === quick().email);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain('reinitialiser-mot-de-passe?token=');
    expect(sent[0]!.text).toContain(encodeURIComponent(`/candidater/${slugA}`));

    const list = await regA.get(`/api/v1/applications?q=Sarr`);
    const row = list.body.data.find((a: { email: string }) => a.email === quick().email);
    expect(row.status).toBe('incomplete');
    expect(row.number).toMatch(/^CAND-\d{4}-\d{5}$/);

    const again = await request(app.getHttpServer()).post(pub('/quick-apply')).send(quick());
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('APPLICATION_EXISTS');
  });
});
