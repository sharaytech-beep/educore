/**
 * Paiements Mobile Money déclarés avec capture d'écran (D-91), sur PostgreSQL : consignes du mode de paiement,
 * déclaration par l'étudiant (capture obligatoire et vérifiée, reste dû et déclarations en attente plafonnés,
 * référence unique), validation par le comptable (paiement « déclaré », reçu, facture soldée, double traitement
 * refusé), refus motivé avec notification, isolation entre établissements et permissions.
 */
import type { INestApplication } from '@nestjs/common';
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
let accA: Agent;
let regA: Agent;
let studentA: Agent;
let otherStudentA: Agent;
let dgB: Agent;
const ids: Record<string, string> = {};
const methods: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('capture-wave'),
]);

async function drain(): Promise<void> {
  for (let k = 0; k < 200; k += 1) {
    await app.get(DomainEventsService).drain();
    const pending = await fx.owner.domainEvent.count({
      where: { institutionId: A.id, processedAt: null, nextAttemptAt: { lte: new Date() } },
    });
    if (pending === 0) return;
    await new Promise((done) => setTimeout(done, 50));
  }
}

function declare(
  agent: Agent,
  invoiceId: string,
  fields: Record<string, string | number>,
  file: Buffer | null = PNG,
) {
  let req = agent.post(`/api/v1/invoices/${invoiceId}/payment-declarations`);
  for (const [k, v] of Object.entries(fields)) req = req.field(k, String(v));
  return file ? req.attach('file', file, 'capture.png') : req;
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('DecA');
  B = await fx.institution('DecB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('de-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  accA = await signIn(app, fx, await fx.user('de-acc', { ...role(A, 'accountant'), mfa: true }));
  regA = await signIn(app, fx, await fx.user('de-reg', role(A, 'registrar')));
  dgB = await signIn(
    app,
    fx,
    await fx.user('de-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  const studentUser = await fx.user('de-etu', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);
  const otherUser = await fx.user('de-etu2', role(A, 'student'));
  otherStudentA = await signIn(app, fx, otherUser);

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
  const program = await dgA.post('/api/v1/programs').send({
    degreeId: degree.body.id,
    code: 'LSIO',
    name: 'Sciences infirmières',
    type: 'professional',
  });
  const level = await dgA
    .post(`/api/v1/programs/${program.body.id}/levels`)
    .send({ code: 'L1', name: 'L1', rank: 1 });
  const klass = await dgA.post('/api/v1/classes').send({
    academicYearId: ids.year,
    programId: program.body.id,
    levelId: level.body.id,
    code: 'LSIO1',
    name: 'LSIO 1',
    capacity: 100,
  });
  await accA.put('/api/v1/finance/settings').send({
    discountApprovalThreshold: 100_000,
    autoInvoice: false,
    autoIssue: true,
    studentCategories: [],
    paymentTermDays: 30,
    remindersEnabled: false,
    reminderDays: [7, 30],
  });
  const s = await dgA.post('/api/v1/students').send({
    student: { lastName: 'Ndiaye', firstName: 'Fatou', sex: 'F' },
    enrollment: {
      academicYearId: ids.year,
      programId: program.body.id,
      levelId: level.body.id,
      classId: klass.body.id,
    },
  });
  expect(s.status).toBe(201);
  ids.student = s.body.id;
  await fx.owner.student.update({ where: { id: ids.student }, data: { userId: studentUser.id } });
  await drain();

  const inv = await accA.post('/api/v1/invoices').send({
    studentId: ids.student,
    label: 'Frais de scolarité',
    lines: [{ label: 'Frais de scolarité', unitAmount: 500_000 }],
    issue: true,
  });
  expect(inv.status, JSON.stringify(inv.body)).toBe(201);
  ids.invoice = inv.body.id;

  const list = await accA.get('/api/v1/finance/payment-methods');
  for (const m of list.body as { id: string; kind: string }[]) methods[m.kind] = m.id;
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('consignes des modes Mobile Money', () => {
  it('le comptable renseigne le numéro marchand, l’étudiant le lit', async () => {
    const res = await accA.patch(`/api/v1/finance/payment-methods/${methods.wave}`).send({
      label: 'Wave',
      requiresReference: true,
      active: true,
      instructions: 'Payer au 77 000 00 00 (IUP-Santé), puis déclarer le paiement.',
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);

    const declarable = await studentA.get('/api/v1/payment-declarations/methods');
    expect(declarable.status).toBe(200);
    const wave = declarable.body.find((m: { kind: string }) => m.kind === 'wave');
    expect(wave.instructions).toContain('77 000 00 00');
    expect(declarable.body.map((m: { kind: string }) => m.kind)).not.toContain('cash');

    const invoice = await studentA.get(`/api/v1/invoices/${ids.invoice}`);
    expect(invoice.body.can.declarePayment).toBe(true);
    expect((await accA.get(`/api/v1/invoices/${ids.invoice}`)).body.can.declarePayment).toBe(false);
  });
});

describe('déclaration par l’étudiant', () => {
  const base = () => ({
    methodId: methods.wave!,
    amount: 200_000,
    paidOn: day(0),
    transactionReference: `WV-${fx.run}-1`,
    payerPhone: '77 111 22 33',
  });

  it('exige une capture d’écran au bon format', async () => {
    expect((await declare(studentA, ids.invoice!, base(), null)).status).toBe(400);
    const text = await declare(studentA, ids.invoice!, base(), Buffer.from('pas une image'));
    expect(text.status).toBe(415);
  });

  it('refuse un mode non Mobile Money, une date future et un montant au-delà du reste dû', async () => {
    expect(
      (await declare(studentA, ids.invoice!, { ...base(), methodId: methods.cash! })).status,
    ).toBe(400);
    expect((await declare(studentA, ids.invoice!, { ...base(), paidOn: day(2) })).status).toBe(400);
    const tooMuch = await declare(studentA, ids.invoice!, { ...base(), amount: 600_000 });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.error.code).toBe('ALLOCATION_EXCEEDS_BALANCE');
  });

  it('enregistre la déclaration « à vérifier » ; aucun paiement n’est encore créé', async () => {
    const res = await declare(studentA, ids.invoice!, base());
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body).toMatchObject({
      status: 'pending',
      amount: 200_000,
      method: { kind: 'wave' },
      payment: null,
      can: { review: false },
    });
    ids.declaration = res.body.id;
    const proof = await studentA.get(`/api/v1/payment-declarations/${ids.declaration}/proof`);
    expect(proof.status).toBe(200);
    expect(proof.headers['content-type']).toContain('image/png');
    expect((await accA.get(`/api/v1/invoices/${ids.invoice}`)).body.paidAmount).toBe(0);
  });

  it('la même référence ne se déclare pas deux fois ; le total en attente reste dans le reste dû', async () => {
    const twice = await declare(studentA, ids.invoice!, { ...base(), amount: 1000 });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('DUPLICATE_TRANSACTION');
    const over = await declare(studentA, ids.invoice!, {
      ...base(),
      amount: 400_000,
      transactionReference: `WV-${fx.run}-2`,
    });
    expect(over.status).toBe(409);
    expect(over.body.error.message).toContain('en cours de vérification');
  });

  it('un autre étudiant, la scolarité et un autre établissement ne voient rien', async () => {
    expect(
      (await declare(otherStudentA, ids.invoice!, { ...base(), transactionReference: 'X-1' }))
        .status,
    ).toBe(404);
    expect(
      (await otherStudentA.get(`/api/v1/payment-declarations/${ids.declaration}`)).status,
    ).toBe(404);
    expect((await otherStudentA.get('/api/v1/payment-declarations')).body.data).toEqual([]);
    expect((await regA.get('/api/v1/payment-declarations')).status).toBe(403);
    expect((await dgB.get(`/api/v1/payment-declarations/${ids.declaration}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/payment-declarations/${ids.declaration}/proof`)).status).toBe(
      404,
    );
  });
});

describe('vérification par le service financier', () => {
  it('l’étudiant ne peut pas valider sa propre déclaration', async () => {
    expect(
      (await studentA.post(`/api/v1/payment-declarations/${ids.declaration}/approve`).send({}))
        .status,
    ).toBe(403);
  });

  it('le comptable voit la file « à vérifier » et valide : paiement déclaré, reçu, facture en partie payée', async () => {
    const list = await accA.get('/api/v1/payment-declarations?status=pending');
    expect(list.status).toBe(200);
    expect(list.body.pending).toBeGreaterThanOrEqual(1);
    expect(list.body.data[0]).toMatchObject({ id: ids.declaration, can: { review: true } });

    const ok = await accA.post(`/api/v1/payment-declarations/${ids.declaration}/approve`).send({});
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.status).toBe('approved');
    expect(ok.body.payment.reference).toBeTruthy();

    const payment = await accA.get(`/api/v1/payments/${ok.body.payment.id}`);
    expect(payment.body).toMatchObject({
      channel: 'declared',
      amount: 200_000,
      externalReference: `WV-${fx.run}-1`,
    });
    const invoice = await accA.get(`/api/v1/invoices/${ids.invoice}`);
    expect(invoice.body).toMatchObject({ paidAmount: 200_000, status: 'partially_paid' });

    const again = await accA
      .post(`/api/v1/payment-declarations/${ids.declaration}/approve`)
      .send({});
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_REVIEWED');
  });

  it('une référence déjà encaissée ne peut plus être déclarée', async () => {
    const res = await declare(studentA, ids.invoice!, {
      methodId: methods.wave!,
      amount: 1000,
      paidOn: day(0),
      transactionReference: `wv-${fx.run}-1`,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_TRANSACTION');
  });

  it('refus motivé : rien n’est encaissé, l’étudiant est prévenu', async () => {
    const res = await declare(studentA, ids.invoice!, {
      methodId: methods.orange_money!,
      amount: 100_000,
      paidOn: day(-1),
      transactionReference: `OM-${fx.run}`,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);

    expect(
      (await accA.post(`/api/v1/payment-declarations/${res.body.id}/reject`).send({ reason: '' }))
        .status,
    ).toBe(400);
    const rejected = await accA
      .post(`/api/v1/payment-declarations/${res.body.id}/reject`)
      .send({ reason: 'Transaction introuvable sur le compte marchand' });
    expect(rejected.status).toBe(200);
    expect(rejected.body).toMatchObject({
      status: 'rejected',
      rejectReason: 'Transaction introuvable sur le compte marchand',
      payment: null,
    });
    expect((await accA.get(`/api/v1/invoices/${ids.invoice}`)).body.paidAmount).toBe(200_000);

    await drain();
    const notifications = await studentA.get('/api/v1/notifications');
    expect(JSON.stringify(notifications.body)).toContain('Paiement déclaré refusé');

    const audit = await dgA.get('/api/v1/audit-logs?q=finance.payment_declaration');
    expect(audit.body.data.map((r: { action: string }) => r.action)).toEqual(
      expect.arrayContaining([
        'finance.payment_declaration.submitted',
        'finance.payment_declaration.approved',
        'finance.payment_declaration.rejected',
      ]),
    );
  });
});
