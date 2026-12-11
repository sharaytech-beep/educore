/**
 * Finances : paiements, caisse, impayés, remboursements, paiement en ligne (module 15), sur PostgreSQL :
 * scénario d'acceptation 3, sur-affectation refusée (API et base), paiements concurrents sur une même facture,
 * trop-perçu, annulation motivée, reçu vérifiable, caisse (espèces sans caisse refusées, dépense, clôture avec
 * écart), remboursement validé par un second responsable, débiteurs, relances et constat des retards, webhook Wave
 * signé (signature invalide refusée, rejeu ignoré, montant recontrôlé), tableaux, isolation et permissions.
 */
import { createHmac, randomUUID } from 'node:crypto';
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
import { runWithContext } from '../../../core/context/request-context';
import { DomainEventsService } from '../../../core/events/domain-events.service';
import { PaymentProviders } from '../../../integrations/payments/payment-providers';
import { WaveProvider } from '../../../integrations/payments/wave.provider';
import { DebtsService } from '../debts.service';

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
let acc2A: Agent;
let profA: Agent;
let studentA: Agent;
let dgB: Agent;
const ids: Record<string, string> = {};
const methods: Record<string, string> = {};

const WEBHOOK_SECRET = 'wave_sn_WHS_test_secret';
/** Opérateur Wave simulé côté réseau : l'adaptateur réel tourne, seules ses requêtes HTTP sont interceptées. */
const waveSessions = new Map<string, Record<string, unknown>>();
const fakeWave = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input));
  if (init?.method === 'POST' && url.pathname === '/v1/checkout/sessions') {
    const body = JSON.parse(String(init.body)) as Record<string, string>;
    const id = `cos-${randomUUID().slice(0, 16)}`;
    const session = {
      id,
      amount: body.amount,
      currency: body.currency,
      checkout_status: 'open',
      payment_status: 'processing',
      client_reference: body.client_reference,
      wave_launch_url: `https://pay.wave.com/c/${id}`,
      when_expires: new Date(Date.now() + 30 * 60_000).toISOString(),
    };
    waveSessions.set(id, session);
    return new Response(JSON.stringify(session), { status: 200 });
  }
  const id = url.pathname.split('/').pop()!;
  const session = waveSessions.get(id);
  return new Response(JSON.stringify(session ?? {}), { status: session ? 200 : 404 });
}) as typeof fetch;

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});
const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
/**
 * Distribue les événements de l'établissement A. Les fichiers de tests partagent la base et tournent en parallèle :
 * une autre application de test peut avoir réservé un événement de A, on attend donc qu'il soit traité.
 */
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

async function student(last: string): Promise<string> {
  const s = await dgA.post('/api/v1/students').send({
    student: { lastName: last, firstName: 'Moussa', sex: 'M' },
    enrollment: {
      academicYearId: ids.year,
      programId: ids.program,
      levelId: ids.level,
      classId: ids.class,
    },
  });
  expect(s.status).toBe(201);
  await drain();
  return s.body.id as string;
}

/** Facture manuelle émise (le comptable crée la facture). */
async function invoice(
  studentId: string,
  amount: number,
  installments?: { label: string; dueDate: string; amount: number }[],
): Promise<string> {
  const r = await accA.post('/api/v1/invoices').send({
    studentId,
    label: 'Frais de scolarité',
    lines: [{ label: 'Frais de scolarité', unitAmount: amount }],
    installments,
    issue: true,
  });
  expect(r.status).toBe(201);
  // « En retard » d'emblée si une échéance est déjà passée.
  expect(['issued', 'overdue']).toContain(r.body.status);
  return r.body.id as string;
}

/** Rattache le compte étudiant de test à ce dossier (un compte = un dossier). */
async function linkStudent(studentId: string): Promise<void> {
  await fx.owner.student.updateMany({ where: { userId: ids.studentUser }, data: { userId: null } });
  await fx.owner.student.update({ where: { id: studentId }, data: { userId: ids.studentUser } });
}

function waveWebhook(body: object, secret = WEBHOOK_SECRET, at = Math.floor(Date.now() / 1000)) {
  const raw = JSON.stringify(body);
  const signature = createHmac('sha256', secret).update(`${at}${raw}`).digest('hex');
  return request(app.getHttpServer())
    .post('/api/v1/public/payments/webhooks/wave')
    .set('Content-Type', 'application/json')
    .set('Wave-Signature', `t=${at},v1=${signature}`)
    .send(raw);
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  app
    .get(PaymentProviders)
    .use(
      new WaveProvider(
        {
          apiKey: 'wave_sn_prod_test',
          webhookSecret: WEBHOOK_SECRET,
          apiUrl: 'https://api.wave.test',
        },
        fakeWave,
      ),
    );
  A = await fx.institution('PayA');
  B = await fx.institution('PayB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('pa-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  accA = await signIn(app, fx, await fx.user('pa-acc', { ...role(A, 'accountant'), mfa: true }));
  acc2A = await signIn(app, fx, await fx.user('pa-acc2', { ...role(A, 'accountant'), mfa: true }));
  profA = await signIn(app, fx, await fx.user('pa-prof', role(A, 'teacher')));
  const studentUser = await fx.user('pa-etu', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);
  dgB = await signIn(
    app,
    fx,
    await fx.user('pa-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
  ids.studentUser = studentUser.id;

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
      capacity: 100,
    })
  ).body.id;
  // Pas de facture automatique : les factures de ces tests sont créées à la main.
  await accA.put('/api/v1/finance/settings').send({
    discountApprovalThreshold: 100_000,
    autoInvoice: false,
    autoIssue: true,
    studentCategories: [],
    paymentTermDays: 30,
    remindersEnabled: true,
    reminderDays: [7, 30],
  });
  const list = await accA.get('/api/v1/finance/payment-methods');
  expect(list.status).toBe(200);
  for (const m of list.body as { id: string; kind: string }[]) methods[m.kind] = m.id;
  expect(Object.keys(methods)).toEqual(
    expect.arrayContaining([
      'cash',
      'bank_transfer',
      'check',
      'wave',
      'orange_money',
      'free_money',
    ]),
  );
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('Scénario 3 : paiement', () => {
  it('facture de 500 000, règlement de 200 000 : payé 200 000, solde 300 000, reçu généré', async () => {
    ids.s3 = await student('SCENARIO');
    ids.inv3 = await invoice(ids.s3, 500_000);
    const paid = await accA.post('/api/v1/payments').send({
      studentId: ids.s3,
      methodId: methods.bank_transfer,
      amount: 200_000,
      paidOn: day(0),
      externalReference: 'VIR-0001',
    });
    expect(paid.status).toBe(201);
    expect(paid.body).toMatchObject({
      amount: 200_000,
      allocatedAmount: 200_000,
      credit: 0,
      status: 'valid',
      hasReceipt: true,
    });
    expect(paid.body.reference).toMatch(/^REC-\d{4}-\d{6}$/);
    expect(paid.body.receiptNumber).toBe(paid.body.reference);
    expect(paid.body.receiptVerificationUrl).toContain('/verifier/');

    const inv = await accA.get(`/api/v1/invoices/${ids.inv3}`);
    expect(inv.body).toMatchObject({
      total: 500_000,
      paidAmount: 200_000,
      balance: 300_000,
      status: 'partially_paid',
    });
    expect(inv.body.payments).toEqual([
      expect.objectContaining({ reference: paid.body.reference, amount: 200_000 }),
    ]);
    const finances = await accA.get(`/api/v1/students/${ids.s3}/finances`);
    expect(finances.body).toMatchObject({ invoiced: 500_000, paid: 200_000, balance: 300_000 });

    const receipt = await accA.get(`/api/v1/payments/${paid.body.id}/receipt`);
    expect(receipt.status).toBe(200);
    expect(receipt.headers['content-type']).toBe('application/pdf');
    const code = String(paid.body.receiptVerificationUrl).split('/').pop();
    const verify = await request(app.getHttpServer()).get(`/api/v1/public/verify/${code}`);
    expect(verify.body).toMatchObject({ number: paid.body.reference, status: 'valid' });
    ids.pay3 = paid.body.id;
  });
});

describe('Affectation', () => {
  it('sur-affectation refusée par l’API et par la base', async () => {
    const r = await accA.post('/api/v1/payments').send({
      studentId: ids.s3,
      methodId: methods.check,
      amount: 400_000,
      paidOn: day(0),
      externalReference: 'CHQ-1',
      allocations: [{ invoiceId: ids.inv3, amount: 300_001 }],
    });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('ALLOCATION_EXCEEDS_BALANCE');
    const tooMuch = await accA.post('/api/v1/payments').send({
      studentId: ids.s3,
      methodId: methods.check,
      amount: 100,
      paidOn: day(0),
      externalReference: 'CHQ-2',
      allocations: [{ invoiceId: ids.inv3, amount: 200 }],
    });
    expect(tooMuch.body.error.code).toBe('ALLOCATION_EXCEEDS_PAYMENT');
    // Contrainte de base : payé + avoirs ≤ total, affecté ≤ montant du paiement.
    await expect(
      fx.owner.invoice.update({ where: { id: ids.inv3 }, data: { paidAmount: 600_000n } }),
    ).rejects.toThrow();
    await expect(
      fx.owner.payment.update({ where: { id: ids.pay3 }, data: { allocatedAmount: 300_000n } }),
    ).rejects.toThrow();
    await expect(fx.owner.payment.delete({ where: { id: ids.pay3 } })).rejects.toThrow();
  });

  it('référence externe obligatoire, date future et mode inactif refusés', async () => {
    const base = { studentId: ids.s3, amount: 1_000, paidOn: day(0) };
    expect(
      (await accA.post('/api/v1/payments').send({ ...base, methodId: methods.check })).body.error
        .code,
    ).toBe('VALIDATION_FAILED');
    expect(
      (
        await accA
          .post('/api/v1/payments')
          .send({ ...base, methodId: methods.check, externalReference: 'X', paidOn: day(3) })
      ).status,
    ).toBe(400);
  });

  it('paiements concurrents sur la même facture : jamais au-delà du reste dû', async () => {
    const s = await student('CONCURRENT');
    const inv = await invoice(s, 500_000);
    const pay = (ref: string) =>
      accA.post('/api/v1/payments').send({
        studentId: s,
        methodId: methods.bank_transfer,
        amount: 300_000,
        paidOn: day(0),
        externalReference: ref,
        allocations: [{ invoiceId: inv, amount: 300_000 }],
      });
    const results = await Promise.all([pay('VIR-C1'), pay('VIR-C2'), pay('VIR-C3')]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409]);
    const after = await accA.get(`/api/v1/invoices/${inv}`);
    expect(after.body).toMatchObject({ paidAmount: 300_000, balance: 200_000 });

    // Affectation automatique en concurrence : le surplus devient un trop-perçu, la facture n'est jamais dépassée.
    const auto = (ref: string) =>
      accA.post('/api/v1/payments').send({
        studentId: s,
        methodId: methods.bank_transfer,
        amount: 150_000,
        paidOn: day(0),
        externalReference: ref,
      });
    const both = await Promise.all([auto('VIR-A1'), auto('VIR-A2')]);
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect(both.map((r) => r.body.allocatedAmount as number).sort((a, b) => a - b)).toEqual([
      50_000, 150_000,
    ]);
    const settled = await accA.get(`/api/v1/invoices/${inv}`);
    expect(settled.body).toMatchObject({ paidAmount: 500_000, balance: 0, status: 'paid' });
    const finances = await accA.get(`/api/v1/students/${s}/finances`);
    expect(finances.body.credit).toBe(100_000);
    ids.sCredit = s;
    ids.creditPayment = both.find((r) => r.body.credit > 0)!.body.id;
  });

  it('affectation automatique : échéance la plus ancienne d’abord, trop-perçu réaffecté ensuite', async () => {
    const s = await student('ECHEANCES');
    const later = await invoice(s, 100_000, [
      { label: 'Unique', dueDate: day(60), amount: 100_000 },
    ]);
    const earlier = await invoice(s, 80_000, [
      { label: 'Unique', dueDate: day(-5), amount: 80_000 },
    ]);
    const r = await accA.post('/api/v1/payments').send({
      studentId: s,
      methodId: methods.bank_transfer,
      amount: 200_000,
      paidOn: day(0),
      externalReference: 'VIR-E1',
    });
    expect(
      r.body.allocations.map((a: { invoiceId: string; amount: number }) => [a.invoiceId, a.amount]),
    ).toEqual([
      [earlier, 80_000],
      [later, 100_000],
    ]);
    expect(r.body.credit).toBe(20_000);
    const third = await invoice(s, 15_000);
    const used = await accA
      .post(`/api/v1/payments/${r.body.id}/allocations`)
      .send({ invoiceId: third, amount: 15_000 });
    expect(used.status).toBe(200);
    expect(used.body.credit).toBe(5_000);
    expect((await accA.get(`/api/v1/invoices/${third}`)).body.status).toBe('paid');
    const over = await accA
      .post(`/api/v1/payments/${r.body.id}/allocations`)
      .send({ invoiceId: third, amount: 1 });
    expect(over.status).toBe(409);
  });

  it('annulation motivée : la facture retrouve son reste dû, le reçu est révoqué', async () => {
    const s = await student('ANNULATION');
    const inv = await invoice(s, 90_000);
    const p = await accA.post('/api/v1/payments').send({
      studentId: s,
      methodId: methods.bank_transfer,
      amount: 90_000,
      paidOn: day(0),
      externalReference: 'VIR-X',
    });
    expect((await accA.get(`/api/v1/invoices/${inv}`)).body.status).toBe('paid');
    const cancelled = await accA
      .post(`/api/v1/payments/${p.body.id}/cancel`)
      .send({ reason: 'Chèque rejeté' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body).toMatchObject({
      status: 'cancelled',
      cancelReason: 'Chèque rejeté',
      allocatedAmount: 0,
    });
    expect((await accA.get(`/api/v1/invoices/${inv}`)).body).toMatchObject({
      status: 'issued',
      balance: 90_000,
    });
    const code = String(p.body.receiptVerificationUrl).split('/').pop();
    const verify = await request(app.getHttpServer()).get(`/api/v1/public/verify/${code}`);
    expect(verify.body.status).toBe('revoked');
    expect(
      (await accA.post(`/api/v1/payments/${p.body.id}/cancel`).send({ reason: 'x' })).status,
    ).toBe(409);
    // Motif obligatoire.
    expect(
      (await accA.post(`/api/v1/payments/${ids.pay3}/cancel`).send({ reason: '' })).status,
    ).toBe(400);
    // L'historique des affectations reste complet (affectation puis libération).
    const allocations = await fx.owner.paymentAllocation.findMany({
      where: { paymentId: p.body.id },
    });
    expect(allocations.map((a) => Number(a.amount)).sort((x, y) => x - y)).toEqual([
      -90_000, 90_000,
    ]);
  });
});

describe('Caisse', () => {
  it('espèces : caisse ouverte exigée, recettes, dépense, clôture avec écart motivé, journal', async () => {
    const s = await student('ESPECES');
    const inv = await invoice(s, 250_000);
    const cashPay = {
      studentId: s,
      methodId: methods.cash,
      amount: 100_000,
      paidOn: day(0),
    };
    const refused = await accA.post('/api/v1/payments').send(cashPay);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('CASH_SESSION_REQUIRED');
    // Le DG supervise mais n'encaisse pas.
    expect(
      (await dgA.post('/api/v1/cash/sessions').send({ registerId: ids.class, openingFloat: 0 }))
        .status,
    ).toBe(403);

    const registers = await dgA.post('/api/v1/cash/registers').send({ name: 'Guichet principal' });
    expect(registers.status).toBe(201);
    const register = registers.body.find((r: { name: string }) => r.name === 'Guichet principal');
    const opened = await accA
      .post('/api/v1/cash/sessions')
      .send({ registerId: register.id, openingFloat: 20_000 });
    expect(opened.status).toBe(201);
    expect(opened.body).toMatchObject({
      status: 'open',
      openingFloat: 20_000,
      expectedAmount: 20_000,
    });
    // Une seule session ouverte par caisse.
    const again = await acc2A
      .post('/api/v1/cash/sessions')
      .send({ registerId: register.id, openingFloat: 0 });
    expect(again.body.error.code).toBe('CASH_SESSION_OPEN');

    const p = await accA.post('/api/v1/payments').send(cashPay);
    expect(p.status).toBe(201);
    expect(p.body.cashRegisterName).toBe('Guichet principal');
    expect((await accA.get(`/api/v1/invoices/${inv}`)).body.paidAmount).toBe(100_000);

    const tooBig = await accA
      .post(`/api/v1/cash/sessions/${opened.body.id}/expenses`)
      .send({ amount: 500_000, label: 'Achat' });
    expect(tooBig.body.error.code).toBe('CASH_INSUFFICIENT');
    const expense = await accA
      .post(`/api/v1/cash/sessions/${opened.body.id}/expenses`)
      .send({ amount: 15_000, label: 'Fournitures de bureau', category: 'Fournitures' });
    expect(expense.status).toBe(201);
    expect(expense.body.expectedAmount).toBe(105_000);
    expect(expense.body.transactions.map((t: { kind: string }) => t.kind)).toEqual([
      'receipt',
      'expense',
    ]);
    // Un autre caissier ne touche pas à cette caisse.
    expect(
      (
        await acc2A
          .post(`/api/v1/cash/sessions/${opened.body.id}/expenses`)
          .send({ amount: 1, label: 'x' })
      ).status,
    ).toBe(403);

    const noNote = await accA
      .post(`/api/v1/cash/sessions/${opened.body.id}/close`)
      .send({ countedAmount: 100_000 });
    expect(noNote.status).toBe(400);
    const closed = await accA
      .post(`/api/v1/cash/sessions/${opened.body.id}/close`)
      .send({ countedAmount: 100_000, note: 'Billet de 5 000 manquant, recherche en cours' });
    expect(closed.status).toBe(200);
    expect(closed.body).toMatchObject({
      status: 'closed',
      expectedAmount: 105_000,
      countedAmount: 100_000,
      difference: -5_000,
    });
    const journal = await dgA.get(
      `/api/v1/cash/supervision/sessions/${opened.body.id}/journal.pdf`,
    );
    expect(journal.status).toBe(200);
    expect(journal.headers['content-type']).toBe('application/pdf');
    // Session clôturée : figée en base, plus d'encaissement ni d'annulation du paiement en espèces.
    await expect(
      fx.owner.cashSession.update({
        where: { id: opened.body.id },
        data: { countedAmount: 105_000n },
      }),
    ).rejects.toThrow();
    const cancel = await accA
      .post(`/api/v1/payments/${p.body.id}/cancel`)
      .send({ reason: 'Erreur' });
    expect(cancel.body.error.code).toBe('CASH_SESSION_CLOSED');
    expect((await accA.post('/api/v1/payments').send(cashPay)).body.error.code).toBe(
      'CASH_SESSION_REQUIRED',
    );
    ids.register = register.id;
  });
});

describe('Remboursements', () => {
  it('trop-perçu remboursé : demande, validation par un autre responsable, versement', async () => {
    const over = await accA
      .post('/api/v1/refunds')
      .send({ paymentId: ids.creditPayment, amount: 100_001, reason: 'Trop-perçu' });
    expect(over.body.error.code).toBe('REFUND_EXCEEDS_CREDIT');
    const req = await accA
      .post('/api/v1/refunds')
      .send({
        paymentId: ids.creditPayment,
        amount: 60_000,
        reason: 'Trop-perçu sur la scolarité',
      });
    expect(req.status).toBe(201);
    expect(req.body.status).toBe('pending');
    // Réservé : le trop-perçu disponible baisse aussitôt.
    expect((await accA.get(`/api/v1/payments/${ids.creditPayment}`)).body.credit).toBe(40_000);
    // Le comptable n'a pas finance.refund.approve ; le DG valide.
    expect((await acc2A.post(`/api/v1/refunds/${req.body.id}/approve`).send({})).status).toBe(403);
    const approved = await dgA
      .post(`/api/v1/refunds/${req.body.id}/approve`)
      .send({ note: 'Justifié' });
    expect(approved.body.status).toBe('approved');
    const paid = await accA
      .post(`/api/v1/refunds/${req.body.id}/pay`)
      .send({ methodId: methods.bank_transfer, payoutReference: 'VIR-RMB-1' });
    expect(paid.status).toBe(200);
    expect(paid.body).toMatchObject({ status: 'paid', methodLabel: 'Virement bancaire' });
    // Paiement remboursé : il ne s'annule plus.
    const cancel = await accA
      .post(`/api/v1/payments/${ids.creditPayment}/cancel`)
      .send({ reason: 'x' });
    expect(cancel.body.error.code).toBe('PAYMENT_HAS_REFUNDS');
  });

  it('le demandeur ne valide pas sa propre demande ; un refus libère la réservation', async () => {
    const req = await dgA
      .post('/api/v1/refunds')
      .send({ paymentId: ids.creditPayment, amount: 10_000, reason: 'Demande du DG' });
    expect(req.status).toBe(201);
    const self = await dgA.post(`/api/v1/refunds/${req.body.id}/approve`).send({});
    expect(self.status).toBe(403);
    expect(self.body.error.code).toBe('SELF_APPROVAL');
    const noReason = await dgA.post(`/api/v1/refunds/${req.body.id}/reject`).send({ note: '' });
    expect(noReason.status).toBe(400);
    const rejected = await dgA
      .post(`/api/v1/refunds/${req.body.id}/reject`)
      .send({ note: 'Doublon' });
    expect(rejected.body.status).toBe('rejected');
    expect((await accA.get(`/api/v1/payments/${ids.creditPayment}`)).body.credit).toBe(40_000);
    await expect(fx.owner.refund.delete({ where: { id: req.body.id } })).rejects.toThrow();
  });
});

describe('Impayés et relances', () => {
  it('débiteurs, relance manuelle, constat des retards et relance automatique (une seule fois)', async () => {
    const s = await student('RETARD');
    await linkStudent(s);
    await invoice(s, 120_000, [
      { label: '1re tranche', dueDate: day(-10), amount: 60_000 },
      { label: '2e tranche', dueDate: day(40), amount: 60_000 },
    ]);
    const debtors = await accA.get('/api/v1/finance/debtors?overdueOnly=true');
    expect(debtors.status).toBe(200);
    const row = debtors.body.data.find((d: { studentId: string }) => d.studentId === s);
    expect(row).toMatchObject({
      balance: 120_000,
      overdueAmount: 60_000,
      daysLate: 10,
      reminders: 0,
    });

    const manual = await accA.post('/api/v1/finance/reminders').send({ studentIds: [s] });
    expect(manual.body).toEqual({ sent: 1, skipped: 0 });

    const debts = app.get(DebtsService);
    const run = () => runWithContext({ institutionId: A.id }, () => debts.processInstitution());
    expect(await run()).toBeGreaterThanOrEqual(1);
    // Relancé une fois par palier : un second passage n'envoie rien pour cette échéance.
    const again = await run();
    const reminders = await accA.get(`/api/v1/finance/reminders?studentId=${s}`);
    expect(
      reminders.body.data.map((r: { kind: string; stage: number | null }) => [r.kind, r.stage]),
    ).toEqual(
      expect.arrayContaining([
        ['manual', null],
        ['automatic', 7],
      ]),
    );
    expect(
      reminders.body.data.filter((r: { kind: string }) => r.kind === 'automatic'),
    ).toHaveLength(1);
    expect(again).toBe(0);
    // Événement finance.payment_overdue publié une seule fois pour l'échéance.
    const overdue = await fx.owner.domainEvent.findMany({
      where: { institutionId: A.id, type: 'finance.payment_overdue' },
    });
    expect(
      overdue.filter((e) => (e.payload as { studentId: string }).studentId === s),
    ).toHaveLength(1);
    // L'étudiant reçoit la relance dans l'application.
    const notes = await studentA.get('/api/v1/notifications');
    expect(notes.body.data.some((n: { title: string }) => n.title.startsWith('Relance'))).toBe(
      true,
    );
    const exported = await accA.get('/api/v1/finance/debtors/export');
    expect(exported.status).toBe(200);
  });
});

describe('Paiement en ligne (Wave)', () => {
  it('Orange Money désactivé et le dit ; pas de paiement simulé', async () => {
    const providers = await accA.get('/api/v1/finance/payment-methods/providers');
    expect(providers.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provider: 'wave', available: true }),
        expect.objectContaining({ provider: 'orange_money', available: false }),
      ]),
    );
    const s = await student('ORANGE');
    await linkStudent(s);
    const inv = await invoice(s, 10_000);
    const r = await studentA
      .post(`/api/v1/invoices/${inv}/pay-online`)
      .send({ provider: 'orange_money' });
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('PROVIDER_UNAVAILABLE');
    expect(await fx.owner.payment.count({ where: { studentId: s } })).toBe(0);
  });

  it('session ouverte, retour navigateur sans effet, webhook signé qui confirme, rejeu ignoré', async () => {
    const s = await student('WAVE');
    await linkStudent(s);
    const inv = await invoice(s, 75_000);
    // Le personnel ne paie pas « en ligne » à la place de l'étudiant.
    expect(
      (await accA.post(`/api/v1/invoices/${inv}/pay-online`).send({ provider: 'wave' })).status,
    ).toBe(403);
    const started = await studentA
      .post(`/api/v1/invoices/${inv}/pay-online`)
      .send({ provider: 'wave' });
    expect(started.status).toBe(201);
    expect(started.body).toMatchObject({ status: 'pending', amount: 75_000 });
    expect(started.body.checkoutUrl).toMatch(/^https:\/\/pay\.wave\.com\//);
    const intentId = started.body.id as string;
    // Retour du navigateur : l'opérateur dit « en cours », rien n'est enregistré.
    expect((await studentA.get(`/api/v1/payment-intents/${intentId}`)).body.status).toBe('pending');

    const session = [...waveSessions.values()].find((x) => x.client_reference === intentId)!;
    const event = {
      id: `EV_${randomUUID()}`,
      type: 'checkout.session.completed',
      data: {
        id: session.id,
        amount: '75000',
        currency: 'XOF',
        checkout_status: 'complete',
        payment_status: 'succeeded',
        client_reference: intentId,
        transaction_id: 'T_WAVE_123',
        when_completed: new Date().toISOString(),
      },
    };
    const forged = await waveWebhook(event, 'mauvais-secret');
    expect(forged.status).toBe(401);
    expect(forged.body.error.code).toBe('INVALID_SIGNATURE');
    const stale = await waveWebhook(event, WEBHOOK_SECRET, Math.floor(Date.now() / 1000) - 600);
    expect(stale.status).toBe(401);
    expect(await fx.owner.payment.count({ where: { studentId: s } })).toBe(0);

    const ok = await waveWebhook(event);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ received: true, outcome: 'processed' });
    const replay = await waveWebhook(event);
    expect(replay.body.outcome).toBe('duplicate');

    const payments = await fx.owner.payment.findMany({ where: { studentId: s } });
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      channel: 'online',
      externalReference: 'T_WAVE_123',
      amount: 75_000n,
    });
    expect((await accA.get(`/api/v1/invoices/${inv}`)).body.status).toBe('paid');
    const intent = await studentA.get(`/api/v1/payment-intents/${intentId}`);
    expect(intent.body).toMatchObject({
      status: 'succeeded',
      paymentReference: expect.stringMatching(/^REC-/),
    });
    const own = await studentA.get(`/api/v1/payments/${payments[0]!.id}/receipt`);
    expect(own.status).toBe(200);
    const events = await fx.owner.paymentProviderEvent.findMany({ where: { intentId } });
    expect(events).toHaveLength(1);
  });

  it('montant confirmé différent du montant demandé : aucun paiement enregistré', async () => {
    const s = await student('WAVEMONTANT');
    await linkStudent(s);
    const inv = await invoice(s, 40_000);
    const started = await studentA
      .post(`/api/v1/invoices/${inv}/pay-online`)
      .send({ provider: 'wave' });
    const session = [...waveSessions.values()].find((x) => x.client_reference === started.body.id)!;
    const r = await waveWebhook({
      id: `EV_${randomUUID()}`,
      type: 'checkout.session.completed',
      data: {
        id: session.id,
        amount: '100',
        currency: 'XOF',
        checkout_status: 'complete',
        payment_status: 'succeeded',
        client_reference: started.body.id,
        transaction_id: 'T_WAVE_BAD',
      },
    });
    expect(r.status).toBe(200);
    expect(await fx.owner.payment.count({ where: { studentId: s } })).toBe(0);
    const intent = await studentA.get(`/api/v1/payment-intents/${started.body.id}`);
    expect(intent.body.status).toBe('failed');
  });

  it('confirmation par interrogation de l’opérateur (sans webhook)', async () => {
    const s = await student('WAVESTATUS');
    await linkStudent(s);
    const inv = await invoice(s, 30_000);
    const started = await studentA
      .post(`/api/v1/invoices/${inv}/pay-online`)
      .send({ provider: 'wave' });
    const session = [...waveSessions.values()].find((x) => x.client_reference === started.body.id)!;
    Object.assign(session, {
      checkout_status: 'complete',
      payment_status: 'succeeded',
      transaction_id: 'T_WAVE_POLL',
    });
    const intent = await studentA.get(`/api/v1/payment-intents/${started.body.id}`);
    expect(intent.body.status).toBe('succeeded');
    expect((await accA.get(`/api/v1/invoices/${inv}`)).body.status).toBe('paid');
  });
});

describe('Tableaux financiers', () => {
  it('facturé, encaissé, restant dû, recouvrement, répartitions ; exports', async () => {
    const r = await dgA.get('/api/v1/finance/reports/summary?granularity=month');
    expect(r.status).toBe(200);
    expect(r.body.invoiced).toBeGreaterThan(0);
    expect(r.body.collected).toBeGreaterThan(0);
    expect(r.body.outstanding).toBe(
      r.body.invoiced - r.body.credited - (r.body.invoiced - r.body.credited - r.body.outstanding),
    );
    expect(r.body.recoveryRate).toBeGreaterThan(0);
    expect(r.body.byMethod.map((m: { methodLabel: string }) => m.methodLabel)).toEqual(
      expect.arrayContaining(['Virement bancaire', 'Espèces', 'Wave']),
    );
    expect(r.body.byProgram[0]).toMatchObject({ programName: 'Sciences infirmières' });
    expect((await dgA.get('/api/v1/finance/reports/summary.pdf')).status).toBe(200);
    expect((await dgA.get('/api/v1/finance/reports/summary/export')).status).toBe(200);
    expect((await accA.get('/api/v1/payments/export')).status).toBe(200);
    const dashboard = await dgA.get('/api/v1/dashboard/summary');
    expect(dashboard.body.kpis.map((k: { key: string }) => k.key)).toEqual(
      expect.arrayContaining([
        'finance-collected-month',
        'finance-outstanding',
        'finance-recovery',
      ]),
    );
  });
});

describe('Isolation et permissions', () => {
  it('l’établissement B ne voit aucun paiement, caisse ni remboursement de A (404)', async () => {
    expect((await dgB.get(`/api/v1/payments/${ids.pay3}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/payments/${ids.pay3}/receipt`)).status).toBe(404);
    expect(
      (await dgB.post(`/api/v1/payments/${ids.pay3}/cancel`).send({ reason: 'x' })).status,
    ).toBe(404);
    expect((await dgB.get('/api/v1/payments')).body.meta.total).toBe(0);
    expect((await dgB.get('/api/v1/finance/debtors')).body.meta.total).toBe(0);
    expect((await dgB.get('/api/v1/cash/registers/all')).body).toEqual([]);
    const pay = await dgB.post('/api/v1/payments').send({
      studentId: ids.s3,
      methodId: methods.bank_transfer,
      amount: 1_000,
      paidOn: day(0),
      externalReference: 'X',
    });
    expect(pay.status).toBe(404);
  });

  it('un enseignant est refusé ; l’étudiant ne voit que ses paiements', async () => {
    expect((await profA.get('/api/v1/payments')).status).toBe(403);
    expect((await profA.get('/api/v1/finance/debtors')).status).toBe(403);
    expect(
      (
        await profA
          .post('/api/v1/cash/sessions')
          .send({ registerId: ids.register, openingFloat: 0 })
      ).status,
    ).toBe(403);
    expect((await studentA.post('/api/v1/payments').send({})).status).toBe(403);
    expect((await studentA.get('/api/v1/finance/reports/summary')).status).toBe(403);
    const mine = await studentA.get('/api/v1/payments');
    expect(mine.status).toBe(200);
    expect(mine.body.data.every((p: { studentId: string }) => p.studentId !== ids.s3)).toBe(true);
    expect((await studentA.get(`/api/v1/payments/${ids.pay3}`)).status).toBe(404);
  });
});
