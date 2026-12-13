/**
 * Finances : grilles, facturation, remises (module 14), sur PostgreSQL : facture automatique à l'inscription selon
 * la grille la plus précise, échéancier sans arrondi, émission numérotée sans trou (y compris en concurrence),
 * remises sous et au-delà du seuil (second validateur), prise en charge par un tiers, avoirs et annulations,
 * facture payée non modifiable (API et déclencheurs), retards, fiche étudiant, isolation et refus par permission.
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
let profA: Agent;
let studentA: Agent;
let dgB: Agent;
const ids: Record<string, string> = {};
const types: Record<string, string> = {};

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

async function enroll(last: string, category: string | null = null): Promise<string> {
  const s = await dgA.post('/api/v1/students').send({
    student: { lastName: last, firstName: 'Awa', sex: 'F', category },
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

async function invoiceOf(studentId: string) {
  const list = await accA.get(`/api/v1/invoices?studentId=${studentId}&kind=invoice`);
  expect(list.status).toBe(200);
  return list.body.data as { id: string; number: string | null; total: number; status: string }[];
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('FinA');
  B = await fx.institution('FinB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('fi-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  accA = await signIn(app, fx, await fx.user('fi-acc', { ...role(A, 'accountant'), mfa: true }));
  regA = await signIn(app, fx, await fx.user('fi-reg', { ...role(A, 'registrar'), mfa: true }));
  profA = await signIn(app, fx, await fx.user('fi-prof', role(A, 'teacher')));
  const studentUser = await fx.user('fi-etu', role(A, 'student'));
  studentA = await signIn(app, fx, studentUser);
  dgB = await signIn(
    app,
    fx,
    await fx.user('fi-dgb', { ...role(B, 'institution_admin'), mfa: true }),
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
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('Paramétrage', () => {
  it('réglages, types de frais par défaut et grilles', async () => {
    const settings = await accA.put('/api/v1/finance/settings').send({
      discountApprovalThreshold: 50_000,
      autoInvoice: true,
      autoIssue: true,
      studentCategories: ['Standard', 'Étranger'],
      paymentTermDays: 30,
      invoiceFooter: 'Banque : compte 0001',
    });
    expect(settings.status).toBe(200);

    const list = await accA.get('/api/v1/finance/fee-types');
    expect(list.status).toBe(200);
    for (const t of list.body as { code: string; id: string }[]) types[t.code] = t.id;
    expect(Object.keys(types)).toEqual(
      expect.arrayContaining(['DOSSIER', 'INSCRIPTION', 'SCOLARITE', 'EXAMEN', 'DIPLOME']),
    );

    const steps3 = [
      { label: '1re tranche', dueDate: day(-10), share: 3334 },
      { label: '2e tranche', dueDate: day(60), share: 3333 },
      { label: '3e tranche', dueDate: day(120), share: 3333 },
    ];
    const level = await accA.post('/api/v1/finance/fee-structures').send({
      academicYearId: ids.year,
      name: 'Licence 1 — tarif standard',
      programId: ids.program,
      levelId: ids.level,
      items: [
        {
          feeTypeId: types.DOSSIER,
          label: 'Frais de dossier',
          amount: 25_000,
          inInstallments: false,
        },
        {
          feeTypeId: types.INSCRIPTION,
          label: 'Inscription',
          amount: 100_000,
          inInstallments: false,
        },
        { feeTypeId: types.SCOLARITE, label: 'Scolarité', amount: 900_000 },
      ],
      plans: [
        {
          name: 'Intégral',
          steps: [{ label: 'Paiement intégral', dueDate: day(30), share: 10_000 }],
        },
        { name: '3 tranches', isDefault: true, steps: steps3 },
      ],
    });
    expect(level.status).toBe(201);
    expect(level.body.total).toBe(1_025_000);
    ids.structureLevel = level.body.id;

    const generic = await accA.post('/api/v1/finance/fee-structures').send({
      academicYearId: ids.year,
      name: 'Tarif général',
      programId: ids.program,
      items: [{ feeTypeId: types.SCOLARITE, label: 'Scolarité', amount: 500_000 }],
      plans: [
        { name: 'Intégral', steps: [{ label: 'Intégral', dueDate: day(30), share: 10_000 }] },
      ],
    });
    expect(generic.status).toBe(201);

    const foreign = await accA.post('/api/v1/finance/fee-structures').send({
      academicYearId: ids.year,
      name: 'Licence 1 — étudiants étrangers',
      programId: ids.program,
      levelId: ids.level,
      studentCategory: 'Étranger',
      items: [
        {
          feeTypeId: types.INSCRIPTION,
          label: 'Inscription',
          amount: 150_000,
          inInstallments: false,
        },
        { feeTypeId: types.SCOLARITE, label: 'Scolarité', amount: 1_200_000 },
      ],
      plans: [
        {
          name: '2 tranches',
          steps: [
            { label: 'T1', dueDate: day(10), share: 5000 },
            { label: 'T2', dueDate: day(90), share: 5000 },
          ],
        },
      ],
    });
    expect(foreign.status).toBe(201);

    const bad = await accA.post('/api/v1/finance/fee-structures').send({
      academicYearId: ids.year,
      name: 'Parts fausses',
      items: [{ feeTypeId: types.SCOLARITE, label: 'Scolarité', amount: 1000 }],
      plans: [{ name: 'X', steps: [{ label: 'A', dueDate: day(1), share: 9000 }] }],
    });
    expect(bad.status).toBe(400);
    const decimals = await accA.post('/api/v1/finance/fee-structures').send({
      academicYearId: ids.year,
      name: 'Décimales',
      items: [{ feeTypeId: types.SCOLARITE, label: 'Scolarité', amount: 1000.5 }],
      plans: [{ name: 'X', steps: [{ label: 'A', dueDate: day(1), share: 10_000 }] }],
    });
    expect(decimals.status).toBe(400);
    const unknownCategory = await accA.post('/api/v1/finance/fee-structures').send({
      academicYearId: ids.year,
      name: 'Catégorie inconnue',
      studentCategory: 'Boursier',
      items: [{ feeTypeId: types.SCOLARITE, label: 'Scolarité', amount: 1000 }],
      plans: [{ name: 'X', steps: [{ label: 'A', dueDate: day(1), share: 10_000 }] }],
    });
    expect(unknownCategory.status).toBe(400);
  });
});

describe('Facturation automatique', () => {
  it('facture émise à l’inscription selon la grille la plus précise, échéancier exact', async () => {
    ids.s1 = await enroll('DIALLO');
    const [inv] = await invoiceOf(ids.s1);
    expect(inv).toBeDefined();
    expect(inv!.total).toBe(1_025_000);
    expect(inv!.number).toMatch(/^FAC-\d{4}-\d{6}$/);
    ids.inv1 = inv!.id;
    const detail = await accA.get(`/api/v1/invoices/${ids.inv1}`);
    expect(detail.body.structureName).toBe('Licence 1 — tarif standard');
    expect(detail.body.planName).toBe('3 tranches');
    expect(detail.body.installments.map((i: { amount: number }) => i.amount)).toEqual([
      425_000, 300_000, 300_000,
    ]);
    // La première tranche est échue depuis 10 jours : la facture est en retard.
    expect(detail.body.status).toBe('overdue');
    const overdue = await accA.get('/api/v1/invoices?status=overdue');
    expect(overdue.body.data.map((i: { id: string }) => i.id)).toContain(ids.inv1);

    // Pas de double facture si l'événement est rejoué ou si l'on refacture à la main.
    const enrollmentId = detail.body.enrollmentId as string;
    const again = await accA.post('/api/v1/invoices/from-structure').send({ enrollmentId });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_INVOICED');
  });

  it('catégorie « Étranger » : grille dédiée', async () => {
    ids.s2 = await enroll('NDIAYE', 'Étranger');
    const [inv] = await invoiceOf(ids.s2);
    expect(inv!.total).toBe(1_350_000);
    const detail = await accA.get(`/api/v1/invoices/${inv!.id}`);
    expect(detail.body.installments.map((i: { amount: number }) => i.amount)).toEqual([
      750_000, 600_000,
    ]);
    ids.inv2 = inv!.id;
  });
});

describe('Remises', () => {
  it('sous le seuil : appliquée aussitôt par un avoir', async () => {
    const res = await accA.post('/api/v1/discounts').send({
      invoiceId: ids.inv1,
      kind: 'reduction',
      mode: 'amount',
      amount: 20_000,
      justification: 'Fratrie inscrite',
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('approved');
    const detail = await accA.get(`/api/v1/invoices/${ids.inv1}`);
    expect(detail.body.creditedAmount).toBe(20_000);
    expect(detail.body.balance).toBe(1_005_000);
    expect(detail.body.creditNotes).toHaveLength(1);
    expect(detail.body.creditNotes[0].number).toMatch(/^AV-\d{4}-\d{5}$/);
    // L'avoir efface la fin de l'échéancier.
    expect(detail.body.installments[2].credited).toBe(20_000);
  });

  it('au-delà du seuil : en attente, validée par un autre responsable que le demandeur', async () => {
    const req = await regA.post('/api/v1/discounts').send({
      invoiceId: ids.inv1,
      kind: 'scholarship',
      mode: 'percent',
      rate: 10,
      feeTypeId: types.SCOLARITE,
      justification: 'Bourse d’excellence',
    });
    expect(req.status).toBe(201);
    expect(req.body.status).toBe('pending');
    expect(req.body.amount).toBe(90_000);
    // La scolarité n'a pas le droit de valider.
    expect((await regA.post(`/api/v1/discounts/${req.body.id}/approve`).send({})).status).toBe(403);
    const ok = await accA.post(`/api/v1/discounts/${req.body.id}/approve`).send({ note: 'Vu' });
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('approved');

    const own = await accA.post('/api/v1/discounts').send({
      invoiceId: ids.inv1,
      kind: 'commercial',
      mode: 'amount',
      amount: 60_000,
      justification: 'Partenariat',
    });
    expect(own.body.status).toBe('pending');
    const self = await accA.post(`/api/v1/discounts/${own.body.id}/approve`).send({});
    expect(self.status).toBe(403);
    expect(self.body.error.code).toBe('SELF_APPROVAL');
    const rejected = await dgA
      .post(`/api/v1/discounts/${own.body.id}/reject`)
      .send({ note: 'Hors politique commerciale' });
    expect(rejected.body.status).toBe('rejected');
    expect(
      (await dgA.post(`/api/v1/discounts/${own.body.id}/reject`).send({ note: 'x' })).status,
    ).toBe(409);

    const detail = await accA.get(`/api/v1/invoices/${ids.inv1}`);
    expect(detail.body.creditedAmount).toBe(110_000);
  });

  it('remise supérieure au reste dû : refusée', async () => {
    const res = await accA.post('/api/v1/discounts').send({
      invoiceId: ids.inv2,
      kind: 'exemption',
      mode: 'amount',
      amount: 2_000_000,
      justification: 'Test',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DISCOUNT_EXCEEDS_BALANCE');
  });

  it('prise en charge : avoir pour l’étudiant et facture au tiers payeur', async () => {
    const tp = await accA.post('/api/v1/finance/third-parties').send({
      name: 'Hôpital Principal',
      kind: 'organization',
      email: 'rh@example.org',
    });
    expect(tp.status).toBe(201);
    const noPayer = await accA.post('/api/v1/discounts').send({
      invoiceId: ids.inv2,
      kind: 'sponsorship',
      mode: 'amount',
      amount: 300_000,
      justification: 'Convention',
    });
    expect(noPayer.status).toBe(400);
    const req = await accA.post('/api/v1/discounts').send({
      invoiceId: ids.inv2,
      kind: 'sponsorship',
      mode: 'amount',
      amount: 300_000,
      thirdPartyId: tp.body.id,
      justification: 'Convention de stage 2026',
    });
    expect(req.body.status).toBe('pending');
    const ok = await dgA.post(`/api/v1/discounts/${req.body.id}/approve`).send({});
    expect(ok.status).toBe(200);
    const thirdInvoices = await accA.get(
      `/api/v1/invoices?thirdPartyId=${tp.body.id}&kind=invoice`,
    );
    expect(thirdInvoices.body.data).toHaveLength(1);
    expect(thirdInvoices.body.data[0]).toMatchObject({
      total: 300_000,
      source: 'discount',
      thirdPartyName: 'Hôpital Principal',
      status: 'issued',
    });
    const detail = await accA.get(`/api/v1/invoices/${ids.inv2}`);
    expect(detail.body.balance).toBe(1_050_000);
  });
});

describe('Factures manuelles, avoirs et annulations', () => {
  it('brouillon, échéancier contrôlé, modification, émission, PDF', async () => {
    const mismatch = await accA.post('/api/v1/invoices').send({
      studentId: ids.s1,
      lines: [{ label: 'Frais de stage', unitAmount: 75_000, feeTypeId: types.STAGE }],
      installments: [{ dueDate: day(10), amount: 70_000 }],
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error.code).toBe('INSTALLMENTS_MISMATCH');

    const draft = await accA.post('/api/v1/invoices').send({
      studentId: ids.s1,
      label: 'Stage',
      lines: [{ label: 'Frais de stage', unitAmount: 75_000, feeTypeId: types.STAGE }],
    });
    expect(draft.status).toBe(201);
    expect(draft.body).toMatchObject({ status: 'draft', number: null, total: 75_000, balance: 0 });
    ids.draft = draft.body.id;

    const updated = await accA.put(`/api/v1/invoices/${ids.draft}`).send({
      label: 'Stage et soutenance',
      lines: [
        { label: 'Frais de stage', unitAmount: 75_000, feeTypeId: types.STAGE },
        { label: 'Soutenance', unitAmount: 40_000, quantity: 2, feeTypeId: types.SOUTENANCE },
      ],
      installments: [
        { dueDate: day(10), amount: 100_000 },
        { dueDate: day(40), amount: 55_000 },
      ],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.total).toBe(155_000);

    // L'étudiant ne voit pas les brouillons.
    await fx.owner.student.update({ where: { id: ids.s1 }, data: { userId: ids.studentUser } });
    expect((await studentA.get(`/api/v1/invoices/${ids.draft}`)).status).toBe(404);

    const issued = await accA.post(`/api/v1/invoices/${ids.draft}/issue`);
    expect(issued.status).toBe(200);
    expect(issued.body.status).toBe('issued');
    expect(issued.body.number).toMatch(/^FAC-/);
    expect((await accA.post(`/api/v1/invoices/${ids.draft}/issue`)).status).toBe(409);
    const locked = await accA.put(`/api/v1/invoices/${ids.draft}`).send({
      lines: [{ label: 'X', unitAmount: 1 }],
    });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('INVOICE_LOCKED');

    const pdf = await accA.get(`/api/v1/invoices/${ids.draft}/pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
  });

  it('avoir limité au reste dû, puis annulation d’une facture émise', async () => {
    const tooMuch = await accA
      .post(`/api/v1/invoices/${ids.draft}/credit-notes`)
      .send({ amount: 200_000, reason: 'Erreur' });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.error.code).toBe('CREDIT_EXCEEDS_BALANCE');
    const noReason = await accA
      .post(`/api/v1/invoices/${ids.draft}/credit-notes`)
      .send({ amount: 5000 });
    expect(noReason.status).toBe(400);
    const credit = await accA
      .post(`/api/v1/invoices/${ids.draft}/credit-notes`)
      .send({ amount: 5_000, reason: 'Erreur de tarif soutenance' });
    expect(credit.status).toBe(201);
    expect(credit.body).toMatchObject({ kind: 'credit_note', total: 5_000, status: 'issued' });

    const cancelled = await accA
      .post(`/api/v1/invoices/${ids.draft}/cancel`)
      .send({ reason: 'Stage reporté à l’an prochain' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('cancelled');
    expect(cancelled.body.creditedAmount).toBe(155_000);
    expect(cancelled.body.creditNotes).toHaveLength(2);
    expect(
      (await accA.post(`/api/v1/invoices/${ids.draft}/cancel`).send({ reason: 'x' })).status,
    ).toBe(409);
  });

  it('annulation d’un brouillon : sans numéro', async () => {
    const draft = await accA.post('/api/v1/invoices').send({
      studentId: ids.s2,
      lines: [{ label: 'Duplicata de carte', unitAmount: 2_000 }],
    });
    const res = await accA
      .post(`/api/v1/invoices/${draft.body.id}/cancel`)
      .send({ reason: 'Doublon' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'cancelled', number: null });
  });

  it('facture payée : avoir qui libère le paiement en trop-perçu, ni modification, ni suppression', async () => {
    const draft = await accA.post('/api/v1/invoices').send({
      studentId: ids.s2,
      lines: [{ label: 'Frais d’examen', unitAmount: 30_000, feeTypeId: types.EXAMEN }],
      issue: true,
    });
    expect(draft.body.status).toBe('issued');
    // Paiement complet par virement (module 15).
    const methods = await accA.get('/api/v1/finance/payment-methods');
    const transfer = methods.body.find((m: { kind: string }) => m.kind === 'bank_transfer');
    const paid = await accA.post('/api/v1/payments').send({
      studentId: ids.s2,
      methodId: transfer.id,
      amount: 30_000,
      paidOn: '2026-12-01',
      externalReference: 'VIR-TEST-1',
      allocations: [{ invoiceId: draft.body.id, amount: 30_000 }],
    });
    expect(paid.status).toBe(201);
    expect((await accA.get(`/api/v1/invoices/${draft.body.id}`)).body.status).toBe('paid');
    // D-64 : l'avoir sur une facture réglée libère la part payée, qui devient un trop-perçu.
    const credit = await accA
      .post(`/api/v1/invoices/${draft.body.id}/credit-notes`)
      .send({ amount: 1_000, reason: 'Geste' });
    expect(credit.status).toBe(201);
    const after = await accA.get(`/api/v1/invoices/${draft.body.id}`);
    expect(after.body).toMatchObject({
      status: 'paid',
      paidAmount: 29_000,
      creditedAmount: 1_000,
      balance: 0,
    });
    expect((await accA.get(`/api/v1/payments/${paid.body.id}`)).body.credit).toBe(1_000);
    expect(
      (await accA.post(`/api/v1/invoices/${draft.body.id}/cancel`).send({ reason: 'x' })).status,
    ).toBe(409);
    await expect(
      fx.owner.invoice.update({ where: { id: draft.body.id }, data: { total: 10_000n } }),
    ).rejects.toThrow();
    await expect(fx.owner.invoice.delete({ where: { id: draft.body.id } })).rejects.toThrow();
    await expect(
      fx.owner.invoiceLine.updateMany({
        where: { invoiceId: draft.body.id },
        data: { label: 'Autre' },
      }),
    ).rejects.toThrow();
  });

  it('numérotation concurrente : numéros uniques et consécutifs', async () => {
    const drafts: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const d = await accA.post('/api/v1/invoices').send({
        studentId: ids.s2,
        lines: [{ label: `Frais divers ${i}`, unitAmount: 1_000 + i }],
      });
      drafts.push(d.body.id);
    }
    const results = await Promise.all(
      drafts.map((id) => accA.post(`/api/v1/invoices/${id}/issue`)),
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
    const seqs = results
      .map((r) => Number((r.body.number as string).split('-').pop()))
      .sort((a, b) => a - b);
    expect(new Set(seqs).size).toBe(6);
    expect(seqs[5]! - seqs[0]!).toBe(5);
  });
});

describe('Fiche étudiant, isolation et permissions', () => {
  it('onglet Finances : soldes, échéances, remises', async () => {
    const res = await accA.get(`/api/v1/students/${ids.s1}/finances`);
    expect(res.status).toBe(200);
    expect(res.body.invoiced).toBe(1_025_000 + 155_000);
    expect(res.body.credited).toBe(110_000 + 155_000);
    expect(res.body.balance).toBe(915_000);
    expect(res.body.overdue).toBeGreaterThan(0);
    expect(res.body.discounts.length).toBeGreaterThanOrEqual(3);

    const own = await studentA.get(`/api/v1/students/${ids.s1}/finances`);
    expect(own.status).toBe(200);
    expect(own.body.balance).toBe(915_000);
    expect(own.body.discounts).toEqual([]);
    expect((await studentA.get(`/api/v1/students/${ids.s2}/finances`)).status).toBe(404);
    const mine = await studentA.get('/api/v1/invoices');
    expect(mine.status).toBe(200);
    expect(mine.body.data.every((i: { studentId: string }) => i.studentId === ids.s1)).toBe(true);
  });

  it('export Excel et PDF de la liste filtrée', async () => {
    const xlsx = await accA.get('/api/v1/invoices/export?kind=invoice');
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
    const pdf = await accA.get('/api/v1/invoices/export.pdf?status=overdue');
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((await studentA.get('/api/v1/invoices/export')).status).toBe(403);
  });

  it('isolation : un autre établissement ne voit rien (404)', async () => {
    expect((await dgB.get(`/api/v1/invoices/${ids.inv1}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/invoices/${ids.inv1}/pdf`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/students/${ids.s1}/finances`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/finance/fee-structures/${ids.structureLevel}`)).status).toBe(
      404,
    );
    expect((await dgB.get('/api/v1/invoices')).body.data).toEqual([]);
    expect(
      (
        await dgB
          .post(`/api/v1/invoices/${ids.inv1}/credit-notes`)
          .send({ amount: 1000, reason: 'Intrusion' })
      ).status,
    ).toBe(404);
  });

  it('permissions : refus pour les rôles non autorisés', async () => {
    expect((await profA.get('/api/v1/invoices')).status).toBe(403);
    expect(
      (
        await regA
          .post('/api/v1/invoices')
          .send({ studentId: ids.s1, lines: [{ label: 'X', unitAmount: 1 }] })
      ).status,
    ).toBe(403);
    expect(
      (
        await regA
          .post(`/api/v1/invoices/${ids.inv1}/credit-notes`)
          .send({ amount: 1, reason: 'x' })
      ).status,
    ).toBe(403);
    expect((await regA.put('/api/v1/finance/settings').send({})).status).toBe(403);
    expect(
      (
        await studentA.post('/api/v1/discounts').send({
          invoiceId: ids.inv1,
          kind: 'reduction',
          mode: 'amount',
          amount: 1,
          justification: 'x',
        })
      ).status,
    ).toBe(403);
  });
});
