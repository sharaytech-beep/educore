/**
 * Ressources humaines (module 23a), sur PostgreSQL : fiches et matricules, contrats (salaire réservé aux
 * rémunérations, pas de chevauchement), congés en jours ouvrés (jours fériés, solde, chevauchement, justificatif,
 * décision par un autre que le demandeur, notification), rémunérations du mois (reprise des contrats, clôture,
 * export), permissions, isolation des établissements, module désactivé.
 */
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
let rhA: Agent;
let profA: Agent;
let accA: Agent;
let dgB: Agent;
let profUser: Awaited<ReturnType<Fixtures['user']>>;
let rhUser: Awaited<ReturnType<Fixtures['user']>>;
const ids: Record<string, string> = {};

const role = (inst: Inst, code: string) => ({
  memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
});

/** Année suivante : les congés demandés sont dans le futur, quel que soit le jour du test. */
const YEAR = new Date().getUTCFullYear() + 1;
/** Premier lundi du mois (1-12) de YEAR, décalé de `offset` jours. */
function monday(month: number, offset = 0): string {
  const d = new Date(Date.UTC(YEAR, month - 1, 1));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
const PERIOD = `${YEAR}-02`;

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('RhA');
  B = await fx.institution('RhB');
  dgA = await signIn(
    app,
    fx,
    await fx.user('rh-dga', { ...role(A, 'institution_admin'), mfa: true }),
  );
  rhUser = await fx.user('rh-rha', { ...role(A, 'hr_manager'), mfa: true });
  rhA = await signIn(app, fx, rhUser);
  profUser = await fx.user('rh-prof', role(A, 'teacher'));
  profA = await signIn(app, fx, profUser);
  accA = await signIn(app, fx, await fx.user('rh-acc', role(A, 'accountant')));
  dgB = await signIn(
    app,
    fx,
    await fx.user('rh-dgb', { ...role(B, 'institution_admin'), mfa: true }),
  );
});

afterAll(async () => {
  await app?.close();
  await fx.close();
});

describe('personnel', () => {
  it('le responsable RH crée un poste et des fiches numérotées, reliées à un compte', async () => {
    const position = await rhA.post('/api/v1/hr/positions').send({ title: 'Enseignant permanent' });
    expect(position.status).toBe(201);
    ids.position = position.body.id;
    expect(
      (await rhA.post('/api/v1/hr/positions').send({ title: ' enseignant PERMANENT ' })).status,
    ).toBe(409);

    const prof = await rhA.post('/api/v1/hr/employees').send({
      firstName: 'Awa',
      lastName: 'Ndiaye',
      hireDate: `${YEAR - 3}-09-01`,
      positionId: ids.position,
      userId: profUser.id,
      phone: '+221 77 000 00 00',
    });
    expect(prof.status).toBe(201);
    expect(prof.body.employeeNumber).toMatch(/^EMP-\d{4}$/);
    expect(prof.body).toMatchObject({ positionTitle: 'Enseignant permanent', status: 'active' });
    ids.prof = prof.body.id;

    const rh = await rhA.post('/api/v1/hr/employees').send({
      firstName: 'Moussa',
      lastName: 'Diop',
      hireDate: `${YEAR - 2}-01-15`,
      userId: rhUser.id,
    });
    expect(rh.status).toBe(201);
    expect(rh.body.employeeNumber).not.toBe(prof.body.employeeNumber);
    ids.rh = rh.body.id;

    const twice = await rhA
      .post('/api/v1/hr/employees')
      .send({ firstName: 'X', lastName: 'Y', hireDate: `${YEAR - 1}-01-01`, userId: profUser.id });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('ACCOUNT_ALREADY_LINKED');

    const list = await rhA.get('/api/v1/hr/employees?q=ndiaye');
    expect(list.body.meta.total).toBe(1);
  });

  it('le formulaire liste les comptes membres et enseignants de l’établissement seulement', async () => {
    const res = await rhA.get('/api/v1/hr/options');
    expect(res.status).toBe(200);
    const emails = res.body.accounts.map((a: { email: string }) => a.email);
    expect(emails).toContain(profUser.email);
    expect(emails.some((e: string) => e.startsWith('rh-dgb'))).toBe(false);
    expect((await profA.get('/api/v1/hr/options')).status).toBe(403);
  });

  it('contrats : un CDD a une fin, deux contrats ne se chevauchent pas, le salaire est réservé', async () => {
    const noEnd = await rhA
      .post(`/api/v1/hr/employees/${ids.prof}/contracts`)
      .send({ type: 'fixed_term', startDate: `${YEAR - 3}-09-01` });
    expect(noEnd.status).toBe(400);

    const cdi = await rhA.post(`/api/v1/hr/employees/${ids.prof}/contracts`).send({
      type: 'permanent',
      startDate: `${YEAR - 3}-09-01`,
      grossSalary: 450000,
      weeklyHours: 40,
    });
    expect(cdi.status).toBe(201);
    expect(cdi.body.contracts[0]).toMatchObject({ grossSalary: 450000, current: true });
    ids.contract = cdi.body.contracts[0].id;

    const overlap = await rhA
      .post(`/api/v1/hr/employees/${ids.prof}/contracts`)
      .send({ type: 'service', startDate: `${YEAR}-01-01`, endDate: `${YEAR}-03-31` });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('CONTRACT_OVERLAP');

    await rhA
      .post(`/api/v1/hr/employees/${ids.rh}/contracts`)
      .send({ type: 'permanent', startDate: `${YEAR - 2}-01-15`, grossSalary: 600000 });

    const log = await fx.owner.auditLog.findFirst({
      where: { institutionId: A.id, action: 'hr.contract.saved', entityId: ids.contract },
    });
    expect(log).not.toBeNull();
  });

  it('un employé sort avec une date et un motif ; sa fiche reste', async () => {
    const temp = await rhA
      .post('/api/v1/hr/employees')
      .send({ firstName: 'Fatou', lastName: 'Sarr', hireDate: `${YEAR - 1}-03-01` });
    const missing = await rhA
      .post(`/api/v1/hr/employees/${temp.body.id}/status`)
      .send({ status: 'left', reason: 'Fin de collaboration' });
    expect(missing.status).toBe(400);
    const left = await rhA
      .post(`/api/v1/hr/employees/${temp.body.id}/status`)
      .send({ status: 'left', date: `${YEAR - 1}-12-31`, reason: 'Fin de collaboration' });
    expect(left.status).toBe(200);
    expect(left.body).toMatchObject({ status: 'left', leftOn: `${YEAR - 1}-12-31` });
    expect((await rhA.get(`/api/v1/hr/employees?status=left`)).body.meta.total).toBe(1);
  });

  it('permissions : l’enseignant ne lit pas le personnel ; le comptable n’en voit pas les salaires', async () => {
    expect((await profA.get('/api/v1/hr/employees')).status).toBe(403);
    expect((await profA.post('/api/v1/hr/positions').send({ title: 'Test' })).status).toBe(403);
    expect((await accA.get(`/api/v1/hr/employees/${ids.prof}`)).status).toBe(403);
    expect((await accA.get(`/api/v1/hr/payroll/${PERIOD}`)).status).toBe(403);
  });
});

describe('congés', () => {
  it('types par défaut créés à la première lecture ; jours fériés fixes pré-remplis', async () => {
    const types = await profA.get('/api/v1/hr/leave-types');
    expect(types.status).toBe(200);
    expect(types.body.map((t: { code: string }) => t.code).sort()).toEqual(
      ['ANNUEL', 'EVENEMENT', 'MALADIE', 'MATERNITE', 'SANS_SOLDE'].sort(),
    );
    for (const t of types.body) ids[`type_${t.code}`] = t.id;

    const prefill = await rhA.post('/api/v1/hr/holidays/prefill').send({ year: YEAR });
    expect(prefill.status).toBe(200);
    expect(prefill.body.map((h: { date: string }) => h.date)).toContain(`${YEAR}-05-01`);
    // Un jour férié ajouté à la main (fête mobile) : le mardi de la première semaine de juin.
    const tabaski = await rhA
      .post('/api/v1/hr/holidays')
      .send({ date: monday(6, 1), name: 'Tabaski' });
    expect(tabaski.status).toBe(201);
    expect(
      (await rhA.post('/api/v1/hr/holidays').send({ date: monday(6, 1), name: 'Doublon' })).status,
    ).toBe(409);
  });

  it('le décompte se fait en jours ouvrés, hors week-end et jours fériés', async () => {
    const preview = await profA.get(
      `/api/v1/hr/leaves/preview?startDate=${monday(6)}&endDate=${monday(6, 6)}`,
    );
    expect(preview.status).toBe(200);
    expect(preview.body).toEqual({ days: 4, holidays: [monday(6, 1)] });
  });

  it('l’employé demande un congé ; solde, chevauchement et justificatif sont contrôlés', async () => {
    const asked = await profA
      .post('/api/v1/hr/leaves')
      .field('leaveTypeId', ids.type_ANNUEL!)
      .field('startDate', monday(6))
      .field('endDate', monday(6, 2))
      .field('reason', 'Voyage familial');
    expect(asked.status).toBe(201);
    expect(asked.body).toMatchObject({
      days: 2,
      status: 'pending',
      can: { decide: false, cancel: true },
    });
    ids.leave = asked.body.id;

    const overlap = await profA
      .post('/api/v1/hr/leaves')
      .field('leaveTypeId', ids.type_EVENEMENT!)
      .field('startDate', monday(6, 2))
      .field('endDate', monday(6, 3));
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('LEAVE_OVERLAP');

    const tooLong = await profA
      .post('/api/v1/hr/leaves')
      .field('leaveTypeId', ids.type_ANNUEL!)
      .field('startDate', monday(7))
      .field('endDate', monday(7, 32));
    expect(tooLong.status).toBe(409);
    expect(tooLong.body.error).toMatchObject({
      code: 'INSUFFICIENT_BALANCE',
      details: { remaining: 22 },
    });

    const sick = await profA
      .post('/api/v1/hr/leaves')
      .field('leaveTypeId', ids.type_MALADIE!)
      .field('startDate', monday(9))
      .field('endDate', monday(9));
    expect(sick.status).toBe(400);
    expect(sick.body.error.code).toBe('DOCUMENT_REQUIRED');

    const weekend = await profA
      .post('/api/v1/hr/leaves')
      .field('leaveTypeId', ids.type_ANNUEL!)
      .field('startDate', monday(10, -2))
      .field('endDate', monday(10, -1));
    expect(weekend.body.error.code).toBe('NO_WORKING_DAY');

    const mine = await profA.get('/api/v1/hr/leaves/mine');
    expect(mine.status).toBe(200);
    expect(mine.body.employee.name).toBe('Awa Ndiaye');
    expect(mine.body.requests).toHaveLength(1);
  });

  it('sans fiche employé, pas de demande ; l’enseignant ne voit pas les demandes des autres', async () => {
    const res = await accA
      .post('/api/v1/hr/leaves')
      .field('leaveTypeId', ids.type_ANNUEL!)
      .field('startDate', monday(6))
      .field('endDate', monday(6));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_EMPLOYEE_PROFILE');
    expect((await profA.get('/api/v1/hr/leaves')).status).toBe(403);
    expect(
      (await profA.post(`/api/v1/hr/leaves/${ids.leave}/decision`).send({ decision: 'approved' }))
        .status,
    ).toBe(403);
  });

  it('personne ne décide de sa propre demande ; un refus exige un motif', async () => {
    const own = await rhA
      .post('/api/v1/hr/leaves')
      .field('leaveTypeId', ids.type_EVENEMENT!)
      .field('startDate', monday(8))
      .field('endDate', monday(8, 1));
    expect(own.status).toBe(201);
    expect(own.body.can.decide).toBe(false);
    const self = await rhA
      .post(`/api/v1/hr/leaves/${own.body.id}/decision`)
      .send({ decision: 'approved' });
    expect(self.status).toBe(403);
    expect(self.body.error.code).toBe('SELF_APPROVAL');
    expect(
      (await dgA.post(`/api/v1/hr/leaves/${own.body.id}/decision`).send({ decision: 'approved' }))
        .status,
    ).toBe(200);

    expect(
      (await rhA.post(`/api/v1/hr/leaves/${ids.leave}/decision`).send({ decision: 'rejected' }))
        .status,
    ).toBe(400);
  });

  it('la décision est enregistrée, notifiée à l’employé et ne se refait pas', async () => {
    const list = await rhA.get('/api/v1/hr/leaves?status=pending');
    expect(list.body.data.find((l: { id: string }) => l.id === ids.leave).can.decide).toBe(true);
    const approved = await rhA
      .post(`/api/v1/hr/leaves/${ids.leave}/decision`)
      .send({ decision: 'approved' });
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({ status: 'approved', decidedBy: 'rh-rha Test' });
    const again = await dgA
      .post(`/api/v1/hr/leaves/${ids.leave}/decision`)
      .send({ decision: 'rejected', note: 'Trop tard' });
    expect(again.status).toBe(409);

    const events = app.get(DomainEventsService);
    for (let k = 0; k < 50; k += 1) {
      await events.drain();
      const notification = await fx.owner.notification.findFirst({
        where: { institutionId: A.id, userId: profUser.id, link: '/mes-conges' },
      });
      if (notification) {
        expect(notification.title).toContain('accordé');
        break;
      }
      if (k === 49) throw new Error('notification de décision absente');
    }

    const balance = (await profA.get('/api/v1/hr/leaves/mine')).body;
    expect(balance.requests[0].status).toBe('approved');
  });

  it('l’employé annule un congé accordé à venir ; la trace de la décision reste', async () => {
    const cancelled = await profA.post(`/api/v1/hr/leaves/${ids.leave}/cancel`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body).toMatchObject({ status: 'cancelled', decidedBy: 'rh-rha Test' });
    expect((await profA.post(`/api/v1/hr/leaves/${ids.leave}/cancel`)).status).toBe(409);
  });
});

describe('rémunérations', () => {
  it('« Préparer le mois » reprend le salaire des contrats, une seule fois', async () => {
    const prepared = await rhA.post(`/api/v1/hr/payroll/${PERIOD}/prepare`);
    expect(prepared.status).toBe(200);
    expect(prepared.body.added).toBe(2);
    expect(prepared.body.totals.earnings).toBe(1050000);
    const again = await rhA.post(`/api/v1/hr/payroll/${PERIOD}/prepare`);
    expect(again.body.added).toBe(0);
    expect(again.body.totals.earnings).toBe(1050000);
  });

  it('primes et retenues, puis clôture : le mois ne se modifie plus', async () => {
    const bonus = await rhA.post(`/api/v1/hr/payroll/${PERIOD}/items`).send({
      employeeId: ids.prof,
      kind: 'earning',
      label: 'Heures complémentaires',
      amount: 75000,
    });
    expect(bonus.status).toBe(201);
    const advance = await rhA.post(`/api/v1/hr/payroll/${PERIOD}/items`).send({
      employeeId: ids.prof,
      kind: 'deduction',
      label: 'Avance sur salaire',
      amount: 50000,
    });
    const prof = advance.body.employees.find(
      (e: { employeeId: string }) => e.employeeId === ids.prof,
    );
    expect(prof).toMatchObject({ earnings: 525000, deductions: 50000, balance: 475000 });
    const negative = await rhA
      .post(`/api/v1/hr/payroll/${PERIOD}/items`)
      .send({ employeeId: ids.prof, kind: 'earning', label: 'Erreur', amount: -1 });
    expect(negative.status).toBe(400);
    ids.item = prof.items.find((i: { label: string }) => i.label === 'Avance sur salaire').id;

    const closed = await rhA.post(`/api/v1/hr/payroll/${PERIOD}/close`);
    expect(closed.status).toBe(200);
    expect(closed.body.closed).toBe(true);
    const late = await rhA
      .post(`/api/v1/hr/payroll/${PERIOD}/items`)
      .send({ employeeId: ids.prof, kind: 'earning', label: 'Oubli', amount: 1000 });
    expect(late.status).toBe(409);
    expect((await rhA.delete(`/api/v1/hr/payroll/items/${ids.item}`)).status).toBe(409);
  });

  it('le comptable exporte le mois en Excel', async () => {
    const res = await accA.get(`/api/v1/hr/payroll/${PERIOD}/export`).buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect((await profA.get(`/api/v1/hr/payroll/${PERIOD}/export`)).status).toBe(403);
  });
});

describe('isolation et module', () => {
  it('l’établissement B ne voit ni ne modifie le personnel de A (404)', async () => {
    expect((await dgB.get(`/api/v1/hr/employees/${ids.prof}`)).status).toBe(404);
    expect(
      (
        await dgB.put(`/api/v1/hr/employees/${ids.prof}`).send({
          firstName: 'X',
          lastName: 'Y',
          hireDate: `${YEAR}-01-01`,
        })
      ).status,
    ).toBe(404);
    expect((await dgB.get('/api/v1/hr/employees')).body.meta.total).toBe(0);
    expect((await dgB.post(`/api/v1/hr/leaves/${ids.leave}/cancel`)).status).toBe(404);
    expect((await dgB.delete(`/api/v1/hr/payroll/items/${ids.item}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/hr/payroll/${PERIOD}`)).body.employees).toEqual([]);
    const link = await dgB
      .post('/api/v1/hr/employees')
      .send({ firstName: 'X', lastName: 'Y', hireDate: `${YEAR}-01-01`, userId: profUser.id });
    expect(link.status).toBe(404);
  });

  it('module RH désactivé : accès refusé, données conservées', async () => {
    await fx.owner.institutionModule.upsert({
      where: { institutionId_moduleCode: { institutionId: A.id, moduleCode: 'hr' } },
      create: { institutionId: A.id, moduleCode: 'hr', enabled: false },
      update: { enabled: false },
    });
    const res = await rhA.get('/api/v1/hr/employees');
    expect(res.status).toBe(403);
    expect(await fx.owner.employee.count({ where: { institutionId: A.id } })).toBe(3);
    await fx.owner.institutionModule.update({
      where: { institutionId_moduleCode: { institutionId: A.id, moduleCode: 'hr' } },
      data: { enabled: true },
    });
    expect((await rhA.get('/api/v1/hr/employees')).status).toBe(200);
  });

  it('congés désactivés seuls : le personnel et les rémunérations restent ouverts (D-109)', async () => {
    const toggle = (module: string, enabled: boolean) =>
      dgA.patch(`/api/v1/institution/modules/${module}`).send({ enabled });
    const leaves = await fx.owner.leaveRequest.count({ where: { institutionId: A.id } });
    expect(leaves).toBeGreaterThan(0);

    expect((await toggle('hr_leave', false)).status).toBe(200);
    const closed = await profA.get('/api/v1/hr/leaves/mine');
    expect(closed.status).toBe(403);
    expect(closed.body.error.code).toBe('MODULE_DISABLED');
    expect((await dgA.get('/api/v1/hr/leaves')).status).toBe(403);
    expect((await rhA.get('/api/v1/hr/employees')).status).toBe(200);
    expect((await rhA.get(`/api/v1/hr/employees/${ids.prof}`)).status).toBe(200);
    const me = (await dgA.get('/api/v1/auth/me')).body;
    expect(me.disabledModules).toEqual(['hr_leave']);
    expect(me.permissions).not.toContain('hr.leave.approve');
    expect(me.permissions).toContain('hr.payroll.manage');
    // Le choix d'un établissement ne change rien pour un autre ; les demandes sont conservées.
    expect((await dgB.get('/api/v1/hr/leaves')).status).toBe(200);
    expect(await fx.owner.leaveRequest.count({ where: { institutionId: A.id } })).toBe(leaves);

    expect((await toggle('hr_leave', true)).status).toBe(200);
    expect((await dgA.get('/api/v1/hr/leaves')).status).toBe(200);
  });

  it('les congés se ferment et se rouvrent avec les ressources humaines', async () => {
    const toggle = (module: string, enabled: boolean) =>
      dgA.patch(`/api/v1/institution/modules/${module}`).send({ enabled });
    expect((await toggle('hr', false)).status).toBe(200);
    expect((await profA.get('/api/v1/hr/leaves/mine')).status).toBe(403);
    const refused = await toggle('hr_leave', true);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('MODULE_DEPENDENCY_DISABLED');
    expect((await toggle('hr', true)).status).toBe(200);
    expect((await profA.get('/api/v1/hr/leaves/mine')).status).toBe(200);
  });

  it('une requête sans session est refusée', async () => {
    expect((await request(app.getHttpServer()).get('/api/v1/hr/employees')).status).toBe(401);
  });
});
